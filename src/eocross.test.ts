import { expect, test } from "vitest";
import { cube3x3x3 } from "cubing/puzzles";
import zz from "../public/data/methods/zz.json";
import cfop from "../public/data/methods/cfop.json";
import { crossGrade, rateCross, solveCross } from "./eocross";
import { holds, resolve, segment, stepsFor } from "./segment";
import type { MethodDef } from "./types";

const zzDef = zz as unknown as MethodDef;
const cfopDef = cfop as unknown as MethodDef;

const setup = async (scramble: string, orientation = "") => {
  const solved = (await cube3x3x3.kpuzzle()).defaultPattern();
  const ref = solved.applyAlg(orientation);
  const conds = resolve(solved, zzDef.phases[0].solved!);
  const home = conds.find((c) => c.c.only !== "orientation")!.s;
  return { solved, ref, conds, home, start: solved.applyAlg(scramble).applyAlg(orientation) };
};

test("the EOCross search finds a solution that works and is no longer than undoing the scramble", async () => {
  for (const orientation of ["", "x2", "x y"]) {
    for (const scramble of ["F", "F D", "R U F' D2", "B' L F R2 U", "R U R' U' F D' L B2"]) {
      const { solved, ref, conds, home, start } = await setup(scramble, orientation);
      const sol = solveCross(solved, ref, start, home, true, orientation)!;
      expect(sol, `${scramble} (${orientation})`).not.toBeNull();
      expect(holds(ref, start.applyAlg(sol.join(" ")), conds), `${sol.join(" ")} solves it`).toBe(true);
      expect(sol.length).toBeLessThanOrEqual(scramble.split(" ").length);
    }
  }
  const { solved, ref, home, start } = await setup("F");
  expect(solveCross(solved, ref, start, home, true)).toEqual(["F'"]);
});

test("without EO it only solves the cross, which can be shorter", async () => {
  const { solved, ref, home, start } = await setup("F2 R");
  const withEO = solveCross(solved, ref, start, home, true)!;
  const plain = solveCross(solved, ref, start, home, false)!;
  expect(plain.length).toBeLessThanOrEqual(withEO.length);
});

test("grades are more forgiving than for F2L pairs", () => {
  expect([crossGrade(6, 6), crossGrade(9, 6), crossGrade(12, 6), crossGrade(13, 6), crossGrade(5, 6)]).toEqual(["good", "good", "inaccurate", "blunder", "brilliant"]);
});

test("a solve's EOCross phase is rated, the other phases are not", async () => {
  for (const [def, ll] of [[zzDef, "coll-epll"], [cfopDef, "oll-pll"]] as const) {
    const scramble = "R U F' D", moves = "D' F U' R'".split(" ").map((move, i) => ({ move, t: (i + 1) * 100 }));
    const base = { at: 1, time: 400, method: "zz", lastLayer: ll, orientation: "", scramble, moves };
    const phases = (await segment(base, stepsFor(def, ll)))!;
    const rated = (await rateCross({ ...base, phases }, def))!;
    expect(rated[0]).not.toBeNull();
    expect(rated[0]!.best!.htm).toBeLessThanOrEqual(4);
    expect(rated[0]!.grade).toBe("good");
    expect(rated.slice(1).every((x) => x === null)).toBe(true);
  }
});
