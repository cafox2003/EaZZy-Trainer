import { expect, test } from "vitest";
import cfop from "../public/data/methods/cfop.json";
import zz from "../public/data/methods/zz.json";
import roux from "../public/data/methods/roux.json";
import { durations, segment, stepsFor } from "./segment";
import type { MethodDef } from "./types";

const defs = { cfop, zz, roux } as Record<string, MethodDef>;
const method = (id: string) => defs[id];
const moves = (s: string, dt = 100) => s.split(" ").filter(Boolean).map((move, i) => ({ move, t: (i + 1) * dt }));

test("a lone AUF leaves every step but the last done at the start", async () => {
  const r = await segment({ scramble: "U", orientation: "", moves: moves("U'") }, stepsFor(method("cfop"), "oll-pll"));
  expect(r!.map((p) => [p.name, p.end])).toEqual([["Cross", 0], ["F2L 1", 0], ["F2L 2", 0], ["F2L 3", 0], ["F2L 4", 0], ["OLL", 0], ["PLL", 100]]);
});

test("the solve is read in the orientation it was done in", async () => {
  // scrambled layer ends up on the bottom after x2, so one D' fixes cross and F2L together
  const r = await segment({ scramble: "U", orientation: "x2", moves: moves("D'") }, stepsFor(method("cfop"), "oll-pll"));
  expect(r!.map((p) => p.end)).toEqual([100, 100, 100, 100, 100, 100, 100]);
  expect(r![0].moves).toBe(1);
});

test("a solve that does not end solved cannot be segmented", async () => {
  expect(await segment({ scramble: "R", orientation: "", moves: moves("U") }, stepsFor(method("cfop"), "zbll"))).toBeNull();
});

test("a broken cross is split from the rest; pause and durations are reported", async () => {
  // scramble F2 R (cross broken, F2L broken), fix with R' F2
  const r = await segment({ scramble: "F2 R", orientation: "", moves: [{ move: "R'", t: 500 }, { move: "F", t: 600 }, { move: "F", t: 700 }] }, stepsFor(method("cfop"), "zbll"));
  expect(durations(r!).reduce((a, b) => a + b, 0)).toBe(700);
  expect(r![0].pause).toBe(500);
});

test("ZZ EOCross needs EO and the whole cross; a D turn breaks only the cross", async () => {
  const d = await segment({ scramble: "D", orientation: "", moves: moves("D'") }, stepsFor(method("zz"), "zbll"));
  expect(d!.map((p) => [p.name, p.end])).toEqual([["EOCross", 100], ["F2L 1", 100], ["F2L 2", 100], ["F2L 3", 100], ["F2L 4", 100], ["ZBLL", 100]]);
  const f = await segment({ scramble: "F", orientation: "", moves: moves("F'") }, stepsFor(method("zz"), "zbll"));
  expect(f![0].end).toBe(100); // F flips edges, so EO is only back after F'
});

test("ZZ COLL accepts corners that are one AUF off", async () => {
  // scramble: U (corners only off by an AUF, EO fine); COLL counts as done immediately
  const r = await segment({ scramble: "U", orientation: "", moves: moves("U'") }, stepsFor(method("zz"), "coll-epll"));
  expect(r!.map((p) => p.end)).toEqual([0, 0, 0, 0, 0, 0, 100]);
});

test("every shipped method file segments a trivially solved cube", async () => {
  for (const id of ["cfop", "zz", "roux"]) {
    const d = method(id);
    for (const ll of Object.keys(d.lastLayer.options)) {
      const r = await segment({ scramble: "U", orientation: "", moves: moves("U'") }, stepsFor(d, ll));
      expect(r, `${id}/${ll}`).not.toBeNull();
    }
  }
});

test("a full random solve segments into ordered phases for every method", async () => {
  const { cube3x3x3 } = await import("cubing/puzzles");
  const { randomScrambleForEvent } = await import("cubing/scramble");
  const { experimentalSolve3x3x3IgnoringCenters } = await import("cubing/search");
  const scramble = (await randomScrambleForEvent("333")).toString();
  const solved = (await cube3x3x3.kpuzzle()).defaultPattern();
  const sol = (await experimentalSolve3x3x3IgnoringCenters(solved.applyAlg(scramble))).toString();
  const ms = moves(sol);
  for (const id of ["cfop", "zz"]) {
    const r = await segment({ scramble, orientation: "", moves: ms }, stepsFor(method(id), "oll-pll"));
    expect(r, id).not.toBeNull();
    const ends = r!.map((p) => p.end);
    expect(ends).toEqual([...ends].sort((a, b) => a - b));
    expect(ends[ends.length - 1]).toBe(ms[ms.length - 1].t);
  }
}, 60000);

test("F2L is split into four pairs that end in order and share the step's group", async () => {
  // R U R' breaks the FR pair only; solving it takes R U' R'
  const r = await segment({ scramble: "R U R'", orientation: "", moves: moves("R U' R'") }, stepsFor(method("cfop"), "oll-pll"));
  expect(r!.map((p) => p.name)).toEqual(["Cross", "F2L 1", "F2L 2", "F2L 3", "F2L 4", "OLL", "PLL"]);
  expect(r!.slice(1, 5).map((p) => p.group)).toEqual([1, 1, 1, 1]);
  const ends = r!.map((p) => p.end);
  expect(ends).toEqual([...ends].sort((a, b) => a - b));
  expect(r!.reduce((a, p) => a + p.moves, 0)).toBe(3);
  expect(r![4].end).toBe(300); // the last pair ends with F2L itself
});

test("pairs are told apart by identity: inserting one that disturbs an earlier pair does not merge phases", async () => {
  // A real solve: BL, FR, FL (its L turns break BL on the way), BR (its R turns break FR on the way).
  const seq = ["U' L U' L' U L U L'", "U' R U' R' U R U R'", "L' U2 L U' L' U L", "U2 R' U' R U R' U' R"];
  const { Alg } = await import("cubing/alg");
  const scramble = new Alg(seq.join(" ")).invert().toString();
  const solution = seq.join(" ").split(" ").flatMap((m) => (m.includes("2") ? [m[0], m[0]] : [m]));
  for (const id of ["cfop", "zz"]) {
    const r = await segment({ scramble, orientation: "", moves: moves(solution.join(" ")) }, stepsFor(method(id), "zbll"));
    const pairs = r!.filter((p) => p.part);
    expect(pairs.map((p) => p.pair), id).toEqual(["BL", "FR", "FL", "BR"]);
    expect(pairs.map((p) => p.moves), id).toEqual([8, 8, 8, 9]);
  }
});
