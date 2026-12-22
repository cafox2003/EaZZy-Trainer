import { expect, test } from "vitest";
import { Alg } from "cubing/alg";
import { cube3x3x3 } from "cubing/puzzles";
import colltxt from "../public/data/algs/coll.txt?raw";
import plltxt from "../public/data/algs/pll.txt?raw";
import zz from "../public/data/methods/zz.json";
import { withSkip } from "./grades";
import type { Analysis } from "./analysis";
import { parseAlgs } from "./data";
import { isFaceAlg } from "./moves";
import { recommend } from "./recommend";
import { holds, segment, stepsFor } from "./segment";
import {
  addItems, algItem, buildDrill, caseOfStep, shortId, minePhases, recordMine, defaultTrainer, isLearned, pickNext, recordAttempt, removeItem, restoreDismissed, suggestItems, weakness,
  type Attempt, type F2LItem, type Item, type TrainerSettings,
} from "./trainer";
import type { MethodDef, Solve, Step } from "./types";

const zzDef = zz as unknown as MethodDef;
const kp = async () => (await cube3x3x3.kpuzzle()).defaultPattern();
const att = (grade: Attempt["grade"], peeked = false): Attempt => ({ at: 0, time: 1000, htm: 10, grade, peeked });
const settings = (over: Partial<TrainerSettings> = {}): TrainerSettings => ({ ...defaultTrainer().settings, ...over });
const f2lItem = (id: string): F2LItem => ({ id, kind: "f2l", label: id, added: 0, source: "auto", attempts: [], pair: "FR", setup: "R U R'", solution: "R U' R'", solutionHtm: 3, goal: { edges: [], corners: [] }, kept: [] });

// A solve with one F2L pair phase and one COLL phase, and made-up gradings for them.
function mockSolve(pairGrade: "good" | "inaccurate" | "blunder", collMoves: number) {
  const moves = Array.from({ length: 4 + collMoves }, (_, i) => ({ move: i % 2 ? "U" : "R", t: i * 100 }));
  const solve = { at: 1, time: 1000, method: "zz", lastLayer: "coll-epll", orientation: "", scramble: "", moves,
    phases: [{ name: "F2L 1", group: 0, part: 1, pair: "FR", end: 0, moves: 4, pause: 0 }, { name: "COLL", group: 1, end: 0, moves: collMoves, pause: 0 }] } as unknown as Solve;
  const steps: Step[] = [{ name: "F2L" }, { name: "COLL", algs: { set: "coll", solves: "corners" } }];
  const analysis: Analysis = {
    recs: [{ pair: "FR", htm: 4, best: { alg: "R U' R'", htm: 3 }, grade: pairGrade, case: { key: "f2l:FR:1", setup: "R U R'", solution: "R U' R'", goal: { edges: [1], corners: [2] }, kept: [] } }, null],
    cross: null,
    cases: [null, { name: "Pi 2", algs: ["R U R'"], best: { alg: "R U R'", htm: 10 } }],
  };
  return { solve, steps, analysis };
}

test("a case is added when graded as bad as the setting asks, and not otherwise", () => {
  const bad = mockSolve("blunder", 18); // COLL: 18 moves against 10 is a blunder too
  expect(suggestItems(bad.solve, bad.steps, bad.analysis, settings()).map((i) => i.id)).toEqual(["f2l:FR:1", "coll:Pi 2"]);

  const mild = mockSolve("inaccurate", 14); // 4 more moves than suggested: inaccurate
  expect(suggestItems(mild.solve, mild.steps, mild.analysis, settings()).map((i) => i.kind)).toEqual(["f2l", "alg"]);
  expect(suggestItems(mild.solve, mild.steps, mild.analysis, settings({ autoAdd: "blunder" }))).toEqual([]);

  const fine = mockSolve("good", 11);
  expect(suggestItems(fine.solve, fine.steps, fine.analysis, settings())).toEqual([]);
  expect(suggestItems(bad.solve, bad.steps, bad.analysis, settings({ autoAdd: "off" }))).toEqual([]);
  expect(suggestItems(bad.solve, bad.steps, bad.analysis, settings({ f2l: false })).map((i) => i.kind)).toEqual(["alg"]);
  expect(suggestItems(bad.solve, bad.steps, bad.analysis, settings({ algs: false })).map((i) => i.kind)).toEqual(["f2l"]);
});

test("removing a case dismisses it for good; duplicates are ignored; restoring lets it back", () => {
  let s = addItems(defaultTrainer(), [f2lItem("a"), f2lItem("b"), f2lItem("a")]);
  expect(s.items.map((i) => i.id)).toEqual(["a", "b"]);
  s = removeItem(s, "a");
  expect(s.items.map((i) => i.id)).toEqual(["b"]);
  expect(addItems(s, [f2lItem("a")]).items.map((i) => i.id)).toEqual(["b"]); // dismissed: does not come back
  expect(addItems(restoreDismissed(s), [f2lItem("a")]).items.map((i) => i.id)).toEqual(["b", "a"]);
});

test("only the last 20 attempts are kept; a case is learned after three clean ones in a row", () => {
  let s = addItems(defaultTrainer(), [f2lItem("a")]);
  for (let i = 0; i < 25; i++) s = recordAttempt(s, "a", att("good"));
  expect(s.items[0].attempts).toHaveLength(20);
  expect(isLearned(s.items[0])).toBe(true);
  s = recordAttempt(s, "a", att("good", true)); // peeking at the alg breaks the streak
  expect(isLearned(s.items[0])).toBe(false);
  s = recordAttempt(recordAttempt(recordAttempt(s, "a", att("brilliant")), "a", att("good")), "a", att("good"));
  expect(isLearned(s.items[0])).toBe(true);
});

test("the weakest case comes first: unseen, then struggling, then learned", () => {
  const mk = (id: string, attempts: Attempt[]): Item => ({ ...f2lItem(id), attempts });
  const state = { ...defaultTrainer(), items: [mk("learned", [att("good"), att("good"), att("good")]), mk("struggling", [att("blunder"), att("good")]), mk("new", [])] };
  const rnd = () => 0;
  expect(pickNext(state, undefined, rnd)!.id).toBe("new");
  expect(pickNext(state, "new", rnd)!.id).toBe("struggling");
  expect(weakness(state.items[0])).toBeLessThan(weakness(state.items[1]));
  // "added" order cycles and never repeats the current case
  const inOrder = { ...state, settings: settings({ order: "added" }) };
  expect(pickNext(inOrder, "learned")!.id).toBe("struggling");
  expect(pickNext(inOrder, "new")!.id).toBe("learned");
  expect(pickNext({ ...defaultTrainer() })).toBeNull();
  const single = { ...defaultTrainer(), items: [f2lItem("only")] };
  expect(pickNext(single, "only")!.id).toBe("only"); // nothing else to offer
});

test("every alg drill starts unsolved and is solved by its own solution, for every starting U turn and orientation", async () => {
  const solved = await kp();
  const sets = { coll: parseAlgs(colltxt), pll: parseAlgs(plltxt) };
  const cases: [string, string, Item["kind"] extends never ? never : "corners" | "all"][] = [["coll", "Pi 2", "corners"], ["coll", "Sune 1", "corners"], ["pll", "T", "all"], ["pll", "Ua", "all"], ["pll", "Gb", "all"]];
  for (const [set, name, solves] of cases) {
    const algs = sets[set as keyof typeof sets].filter((e) => e.name === name).map((e) => e.alg);
    const item = algItem(set, name, algs, solves);
    for (const rot of ["", "x2", "x y'"]) {
      for (const r of [0, 0.3, 0.55, 0.9]) { // picks each of "", U, U', U2 in turn
        const d = buildDrill(solved, item, rot, true, () => r);
        expect(holds(d.ref, d.start, d.goal), `${set} ${name} starts unsolved`).toBe(false);
        expect(holds(d.ref, d.start.applyAlg(d.solution), d.goal), `${set} ${name} (${rot || "standard"}, r=${r}): ${d.solution}`).toBe(true);
        expect(isFaceAlg(d.solution), `${d.solution} uses only face turns`).toBe(true);
        expect(holds(d.ref, d.start.applyAlg("R"), d.goal)).toBe(false);
      }
    }
    expect(buildDrill(solved, item, "", false).expected).toBeGreaterThan(5);
  }
});

test("an F2L position from a real solve can be set up and solved on the virtual cube", async () => {
  const solved = await kp();
  const scramble = "R U R'", quarter = (s: string) => s.split(" ").map((move, i) => ({ move, t: (i + 1) * 100 }));
  const moves = quarter("R U' R'");
  const base = { at: 1, time: 300, method: "zz", lastLayer: "zbll", orientation: "", scramble, moves };
  const phases = (await segment(base, stepsFor(zzDef, "zbll")))!;
  const rec = (await recommend({ ...base, phases }, zzDef))!.find(Boolean)!;
  expect(rec.case).not.toBeNull();

  const c = rec.case!;
  const item: F2LItem = { ...f2lItem(c.key), pair: rec.pair, setup: c.setup, solution: c.solution, solutionHtm: rec.best!.htm, goal: c.goal, kept: c.kept };
  for (const rot of ["", "x2"]) {
    const d = buildDrill(solved, item, rot, true);
    expect(holds(d.ref, d.start, d.goal), "starts with the pair unsolved").toBe(false);
    expect(holds(d.ref, d.start.applyAlg(d.solution), d.goal), `solved by ${d.solution}`).toBe(true);
    expect(holds(d.ref, d.start.applyAlg("U"), d.goal)).toBe(false);
  }
  expect(c.key).toMatch(/^f2l:/);
  expect(new Alg(c.setup).invert().toString()).toBe(new Alg(c.solution).toString());
});

test("your own alg is picked up from a solve, without the U turns around it, and counted on repeats", () => {
  const { solve, steps, analysis } = mockSolve("good", 11);
  const mine = (alg: string) => {
    const moves = alg.split(" ").map((move, i) => ({ move, t: i }));
    return minePhases({ ...solve, moves, phases: [{ ...solve.phases![0], moves: 0 }, { ...solve.phases![1], moves: moves.length }] }, steps, analysis);
  };
  expect(mine("U R U2 R' U'")).toEqual([{ id: "coll:Pi 2", alg: "R U2 R'" }]);
  expect(mine("R U R'")).toEqual([]); // that is the reference alg
  let s = recordMine(defaultTrainer(), mine("U R U2 R'"));
  s = recordMine(s, mine("R U2 R' U"));
  expect(s.mine["coll:Pi 2"]).toEqual([{ alg: "R U2 R'", n: 2 }]);
});

test("a step that leaves the next one nothing to do is brilliant; F2L cases get distinct short ids", () => {
  const phases = [{ moves: 9 }, { moves: 0 }, { moves: 5 }];
  expect(withSkip("blunder", phases, 0)).toBe("brilliant");
  expect(withSkip("blunder", phases, 1)).toBe("blunder"); // the skipped step itself, next one has moves
  expect(withSkip("blunder", phases, 2)).toBe("blunder"); // last step: nothing after it
  expect(withSkip(null, phases, 0)).toBeNull();
  expect(shortId("f2l:FR:a:b:")).toMatch(/^[0-9A-Z]{4}$/);
  expect(shortId("f2l:FR:a:b:")).not.toBe(shortId("f2l:FR:a:c:"));
  expect(shortId("f2l:FR:a:b:")).toBe(shortId("f2l:FR:a:b:"));
});

test("any step with a case can be turned into a trainer item, whatever its grade", () => {
  const { solve, steps, analysis } = mockSolve("good", 11);
  expect(caseOfStep(solve, steps, analysis, 0)).toMatchObject({ kind: "f2l", id: "f2l:FR:1", source: "manual" });
  expect(caseOfStep(solve, steps, analysis, 1)).toMatchObject({ kind: "alg", id: "coll:Pi 2" });
  expect(caseOfStep(solve, steps, analysis, 5)).toBeNull();
});
