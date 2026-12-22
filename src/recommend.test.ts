import { expect, test } from "vitest";
import cfop from "../public/data/methods/cfop.json";
import zz from "../public/data/methods/zz.json";
import { Alg } from "cubing/alg";
import { grade, recommend } from "./recommend";
import { holds, replay, resolve, segment, stepsFor } from "./segment";
import type { MethodDef, Solve } from "./types";

const zzDef = zz as MethodDef;
const cfopDef = cfop as MethodDef;
const mv = (s: string) => s.split(" ").filter(Boolean).map((move, i) => ({ move, t: (i + 1) * 100 }));

async function solveOf(def: MethodDef, scramble: string, moves: string, orientation = "", lastLayer = "zbll"): Promise<Solve> {
  const base = { at: 1, time: 0, method: "zz", lastLayer, orientation, scramble, moves: mv(moves) };
  base.time = base.moves.length * 100;
  return { ...base, phases: (await segment(base, stepsFor(def, lastLayer)))! };
}

test("the pair the user solved is judged against the shortest solution for that pair", async () => {
  const solve = await solveOf(zzDef, "R U R'", "R U' R'");
  const recs = await recommend(solve, zzDef);
  const rec = recs!.find(Boolean)!;
  expect(rec.best!.htm).toBeLessThanOrEqual(3);
  expect(rec.grade).toBe("good");

  const { ref, states } = await replay(solve);
  expect(states[0].applyAlg(rec.best!.alg).isIdentical(ref)).toBe(true);
});

test("grades: shorter is brilliant, then good, inaccurate, blunder", () => {
  expect([grade(2, 3), grade(3, 3), grade(5, 3), grade(6, 3), grade(8, 3), grade(9, 3)])
    .toEqual(["brilliant", "good", "good", "inaccurate", "inaccurate", "blunder"]);
});

test("methods without f2lMoves get no recommendations", async () => {
  const def = { ...(cfop as MethodDef), f2lMoves: undefined };
  const solve = await solveOf(def, "R U R'", "R U' R'");
  expect(await recommend(solve, def)).toBeNull();
});

test("every recommended alg solves its pair without breaking the cross or earlier pairs or EO", async () => {
  // Conjugated U turns (R U R', L' U L ...) keep the cross and every edge oriented but break pairs, like a real ZZ F2L stage.
  const parts = ["R U R'", "R U' R'", "R U2 R'", "R' U R", "L' U L", "L' U' L", "L U L'", "L U2 L'", "U", "U'", "U2", "R U R' U'"];
  let seed = 11;
  const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2147483648) >> 8) % n;
  const scramble = Array.from({ length: 7 }, () => parts[rnd(parts.length)]).join(" ");
  const undo = new Alg(scramble).invert().toString().split(" ").flatMap((m) => (m.includes("2") ? [m[0], m[0]] : [m]));
  const solve = await solveOf(zzDef, scramble, undo.join(" "));
  const recs = (await recommend(solve, zzDef))!;
  const { solved, ref, states } = await replay(solve);

  const steps = stepsFor(zzDef, "zbll");
  const early = resolve(solved, steps[0].solved!); // EOCross
  const units = steps[1].parts!.units.map((u) => ({ name: u.name, c: resolve(solved, u.solved) }));
  let from = 0, checked = 0;
  solve.phases!.forEach((p, i) => {
    const a = from;
    from += p.moves;
    const rec = recs[i];
    if (!rec) return;
    const start = states[a];
    const kept = units.filter((u) => holds(ref, start, u.c));
    const target = units.find((u) => u.name === rec.pair)!;
    if (!rec.best) return;
    const after = start.applyAlg(rec.best.alg);
    expect(holds(ref, after, early), `${rec.pair} ${rec.best.alg} cross/EO`).toBe(true);
    expect(holds(ref, after, target.c), `${rec.pair} ${rec.best.alg} pair`).toBe(true);
    for (const k of kept) expect(holds(ref, after, k.c), `${rec.pair} ${rec.best.alg} kept ${k.name}`).toBe(true);
    expect(rec.best.alg).not.toMatch(/[FB]'?(?!2)/); // no quarter F/B turns: they break EO
    checked++;
  });
  expect(checked).toBeGreaterThan(0);
}, 120000);

const cfopSolve = (scramble: string, moves: string, orientation = "") => solveOf(cfopDef, scramble, moves, orientation, "oll-pll");
const quarterMoves = (alg: string) => alg.split(" ").flatMap((m) => (m.includes("2") ? [m[0], m[0]] : [m]));

test("CFOP: a pair a trigger away from solved is judged against that short fix, F and B allowed", async () => {
  const solve = await cfopSolve("F U F'", "F U' F'");
  const rec = (await recommend(solve, cfopDef))!.find(Boolean)!;
  expect(rec.best!.htm).toBeLessThanOrEqual(3);
  expect(rec.grade).toBe("good");
  const { ref, states } = await replay(solve);
  expect(states[0].applyAlg(rec.best!.alg).isIdentical(ref)).toBe(true);
});

test("CFOP: every recommended alg solves its pair without breaking the cross or earlier pairs, in the standard and a rotated frame", async () => {
  // Conjugated U turns keep the cross but break pairs, like a real F2L stage; here F and B conjugates too.
  const parts = ["R U R'", "R U' R'", "R U2 R'", "R' U R", "L' U L", "L' U' L", "L U L'", "F U F'", "F' U' F", "F U2 F'", "B U B'", "B' U' B", "U", "U'", "U2", "R U R' U'", "F' U F"];
  let seed = 5;
  const rnd = (n: number) => ((seed = (seed * 1103515245 + 12345) % 2147483648) >> 8) % n;
  for (const orientation of ["", "x2"]) {
    // `seen` is the scramble as the user sees it in their own frame; in the x2 frame (cross on the other color) the real scramble is its mirror U<->D, F<->B
    const seen = Array.from({ length: 7 }, () => parts[rnd(parts.length)]).join(" ");
    const scramble = orientation ? seen.replace(/[UDFB]/g, (f) => ({ U: "D", D: "U", F: "B", B: "F" })[f]!) : seen;
    const solve = await cfopSolve(scramble, quarterMoves(new Alg(seen).invert().toString()).join(" "), orientation);
    expect(solve.phases, "segmented").toBeTruthy();
    const recs = (await recommend(solve, cfopDef))!;
    const { solved, ref, states } = await replay(solve);

    const steps = stepsFor(cfopDef, "oll-pll");
    const cross = resolve(solved, steps[0].solved!);
    const units = steps[1].parts!.units.map((u) => ({ name: u.name, c: resolve(solved, u.solved) }));
    let from = 0, checked = 0;
    solve.phases!.forEach((p, i) => {
      const a = from;
      from += p.moves;
      const rec = recs[i];
      if (!rec) return;
      const start = states[a];
      const kept = units.filter((u) => holds(ref, start, u.c));
      const target = units.find((u) => u.name === rec.pair)!;
      expect(rec.best, `${rec.pair} has a recommendation`).toBeTruthy();
      const after = start.applyAlg(rec.best!.alg);
      expect(holds(ref, after, cross), `${rec.pair} ${rec.best!.alg} cross`).toBe(true);
      expect(holds(ref, after, target.c), `${rec.pair} ${rec.best!.alg} pair`).toBe(true);
      for (const k of kept) expect(holds(ref, after, k.c), `${rec.pair} ${rec.best!.alg} kept ${k.name}`).toBe(true);
      checked++;
    });
    expect(checked).toBeGreaterThan(0);
  }
}, 120000);

test("CFOP: the pair search finishes within a time bound on a scrambled F2L", async () => {
  // Pairs that are far from solved are the worst case for the search: a full random-ish F2L mess.
  const scramble = "R U R' F' U' F L' U L B U2 B' R' U R F U' F' L U L' B' U B";
  const solve = await cfopSolve(scramble, quarterMoves(new Alg(scramble).invert().toString()).join(" "));
  const t0 = performance.now();
  const recs = (await recommend(solve, cfopDef))!;
  const ms = performance.now() - t0;
  const n = recs.filter(Boolean).length;
  console.log(`cfop recommend: ${n} pairs in ${ms.toFixed(0)} ms`);
  expect(n).toBeGreaterThan(0);
  expect(ms / n).toBeLessThan(1000);
}, 120000);
