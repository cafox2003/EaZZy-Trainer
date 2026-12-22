import { expect, test } from "vitest";
import cfop from "../public/data/methods/cfop.json";
import zz from "../public/data/methods/zz.json";
import { Alg } from "cubing/alg";
import { grade, recommend } from "./recommend";
import { holds, replay, resolve, segment, stepsFor } from "./segment";
import type { MethodDef, Solve } from "./types";

const zzDef = zz as MethodDef;
const mv = (s: string) => s.split(" ").filter(Boolean).map((move, i) => ({ move, t: (i + 1) * 100 }));

async function solveOf(def: MethodDef, scramble: string, moves: string, orientation = ""): Promise<Solve> {
  const base = { at: 1, time: 0, method: "zz", lastLayer: "zbll", orientation, scramble, moves: mv(moves) };
  base.time = base.moves.length * 100;
  return { ...base, phases: (await segment(base, stepsFor(def, "zbll")))! };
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
  const solve = await solveOf(cfop as MethodDef, "R U R'", "R U' R'");
  expect(await recommend(solve, cfop as MethodDef)).toBeNull();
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
