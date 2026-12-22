import { expect, test } from "vitest";
import { Alg } from "cubing/alg";
import { cube3x3x3 } from "cubing/puzzles";
import colltxt from "../public/data/algs/coll.txt?raw";
import olltxt from "../public/data/algs/oll.txt?raw";
import eplltxt from "../public/data/algs/epll.txt?raw";
import plltxt from "../public/data/algs/pll.txt?raw";
import cfop from "../public/data/methods/cfop.json";
import zz from "../public/data/methods/zz.json";
import { findCases, identifyCase } from "./cases";
import { parseAlgs } from "./data";
import { bottomLayerMask } from "./mask";
import { grade } from "./recommend";
import { holds, resolve, segment, stepsFor } from "./segment";
import type { MethodDef } from "./types";

const AUF = ["", "U", "U2", "U'"];
const SETS = {
  oll: { entries: parseAlgs(olltxt), cases: 57, solves: "orientation" as const },
  coll: { entries: parseAlgs(colltxt), cases: 40, solves: "corners" as const },
  pll: { entries: parseAlgs(plltxt), cases: 21, solves: "all" as const },
  epll: { entries: parseAlgs(eplltxt), cases: 4, solves: "all" as const },
};
const kp = async () => (await cube3x3x3.kpuzzle()).defaultPattern();
const quarters = (alg: string) => alg.split(" ").flatMap((m) => (m.includes("2") ? [m[0], m[0]] : [m])).map((move, i) => ({ move, t: (i + 1) * 100 }));

for (const [set, { entries, cases, solves }] of Object.entries(SETS)) {
  test(`${set}: ${cases} named cases, each alg is valid, same-named algs are one case, different names differ`, async () => {
    expect(new Set(entries.map((e) => e.name)).size).toBe(cases);

    const solved = await kp();
    const f2l = resolve(solved, [{ orbit: "EDGES", out: ["U"] }, { orbit: "CORNERS", out: ["U"] }]);
    const eo = resolve(solved, [{ orbit: "EDGES", only: "orientation" }]);
    const co = resolve(solved, [{ orbit: "CORNERS", only: "orientation" }]);
    const corners = resolve(solved, [{ orbit: "CORNERS" }]);
    const everything = resolve(solved, [{ orbit: "EDGES" }, { orbit: "CORNERS" }]);
    const llOriented = resolve(solved, [{ orbit: "EDGES", any: ["U"], only: "orientation" }, { orbit: "CORNERS", any: ["U"], only: "orientation" }]);
    const orientation = [...f2l, ...llOriented]; // OLL: F2L intact, every last-layer piece oriented, permutation free
    const goal = solves === "all" ? everything : solves === "orientation" ? orientation : corners;
    const centers = JSON.stringify(solved.patternData.CENTERS);
    // a case is its position, ignoring U turns before and after; for COLL the edges are not part of it
    // (for OLL only the orientation of the pieces is, for COLL only the corners)
    const sig = (p: typeof solved) => JSON.stringify(
      solves === "all" ? p.patternData
        : solves === "orientation" ? [p.patternData.EDGES.orientation, p.patternData.CORNERS.orientation]
        : p.patternData.CORNERS);
    const classOf = (alg: string) => {
      const inv = new Alg(alg).invert().toString();
      return AUF.flatMap((a) => AUF.map((b) => sig(solved.applyAlg(`${a} ${inv} ${b}`)))).sort()[0];
    };

    const byName = new Map<string, string>();
    for (const { name, alg } of entries) {
      const effect = solved.applyAlg(alg);
      expect(holds(solved, effect, f2l), `${name}: ${alg} keeps F2L`).toBe(true);
      if (set !== "oll") expect(holds(solved, effect, eo), `${name}: ${alg} keeps EO`).toBe(true);
      expect(JSON.stringify(effect.patternData.CENTERS), `${name}: ${alg} leaves the cube in its orientation`).toBe(centers);
      if (set !== "coll" && set !== "oll") expect(holds(solved, effect, co), `${name}: ${alg} keeps corner orientation`).toBe(true);
      if (set === "epll") expect(AUF.some((u) => holds(solved, effect.applyAlg(u), corners)), `${name}: ${alg} leaves corners alone`).toBe(true);

      const caseState = solved.applyAlg(new Alg(alg).invert());
      expect(AUF.some((u) => holds(solved, caseState.applyAlg(alg).applyAlg(u), goal)), `${name}: ${alg} solves its case`).toBe(true);
      expect(AUF.some((u) => holds(solved, caseState.applyAlg(u), goal)), `${name} is not already solved`).toBe(false);

      const c = classOf(alg);
      expect(byName.get(name) ?? c, `${name}: ${alg} matches the case's other algs`).toBe(c);
      byName.set(name, c);
    }
    expect(new Set(byName.values()).size, `${cases} distinct cases`).toBe(cases);
  }, 120000);

  test(`${set}: identifyCase names every alg's case under any U turn before it, and picks the cheapest reference alg`, async () => {
    const solved = await kp();
    for (const { name, alg } of entries) {
      for (const pre of AUF) {
        const found = identifyCase(solved.applyAlg(`${pre} ${new Alg(alg).invert()}`), solved, solved, entries, solves);
        expect(found?.name, `${name}: ${alg} after ${pre || "no AUF"}`).toBe(name);
        expect(found!.best.htm).toBeLessThanOrEqual(alg.split(" ").filter((m) => !/^[xyz]/.test(m)).length + (pre ? 1 : 0));
      }
    }
    expect(identifyCase(solved.applyAlg("U"), solved, solved, entries, solves)).toBeNull(); // nothing to solve
  }, 120000);
}

test("the bottom-layer mask shows only the four bottom edges and corners, in regular colors", async () => {
  const shown = (m: ReturnType<typeof bottomLayerMask>, orbit: string, first: string) =>
    m.orbits[orbit].pieces.filter((p) => (p?.facelets[0] as unknown) === first).length;
  const oriented = bottomLayerMask(await kp(), "oriented");
  expect([oriented.orbits.EDGES.pieces.length, oriented.orbits.CORNERS.pieces.length, oriented.orbits.CENTERS.pieces.length]).toEqual([12, 8, 6]);
  expect(shown(oriented, "EDGES", "regular")).toBe(4);
  expect(shown(oriented, "EDGES", "dim")).toBe(8);
  expect(shown(oriented, "CORNERS", "regular")).toBe(4);
  // in COLL only an edge's top sticker is shown; the others are ignored
  expect(oriented.orbits.EDGES.pieces.find((p) => (p?.facelets[0] as unknown) === "regular")!?.facelets[1]).toBe("ignored");
  const top = bottomLayerMask(await kp(), "top"); // OLL: top stickers only, of corners too
  expect(top.orbits.CORNERS.pieces.find((p) => (p?.facelets[0] as unknown) === "regular")!?.facelets[1]).toBe("ignored");
  expect(shown(top, "EDGES", "regular")).toBe(4);
  expect(shown(top, "CORNERS", "regular")).toBe(4);
  const full = bottomLayerMask(await kp(), "full");
  expect(full.orbits.EDGES.pieces.find((p) => (p?.facelets[0] as unknown) === "regular")!?.facelets[1]).toBe("regular");
});

test("a ZZ solve's COLL phase gets its case and a grade", async () => {
  const def = zz as unknown as MethodDef;
  const { name, alg } = SETS.coll.entries.find((e) => e.name === "Pi 2")!;
  const moves = quarters(alg);
  const base = { at: 1, time: moves.length * 100, method: "zz", lastLayer: "coll-epll", orientation: "", scramble: new Alg(alg).invert().toString(), moves };
  const phases = (await segment(base, stepsFor(def, "coll-epll")))!;
  const cases = (await findCases({ ...base, phases }, def, async (s) => SETS[s as keyof typeof SETS].entries))!;
  const i = phases.findIndex((p) => p.name === "COLL");
  expect(cases[i]?.name).toBe(name);
  expect(cases[i]?.algs).toContain(alg);
  expect(cases.filter(Boolean)).toHaveLength(1); // the EPLL phase has no moves here, so nothing to judge
});

test("a CFOP PLL gets judged against the shortest reference alg for the case", async () => {
  const def = cfop as unknown as MethodDef;
  const alg = "R U R' U' R' F R2 U' R' U' R U R' F'"; // T perm
  const moves = quarters(alg);
  const base = { at: 1, time: moves.length * 100, method: "cfop", lastLayer: "oll-pll", orientation: "", scramble: new Alg(alg).invert().toString(), moves };
  const phases = (await segment(base, stepsFor(def, "oll-pll")))!;
  const cases = (await findCases({ ...base, phases }, def, async (s) => SETS[s as keyof typeof SETS].entries))!;
  const pll = phases.findIndex((p) => p.name === "PLL");
  expect(cases[pll]?.name).toBe("T");
  expect(grade(14, cases[pll]!.best.htm)).toBe("good");
  expect(grade(cases[pll]!.best.htm + 6, cases[pll]!.best.htm)).toBe("blunder");
});

test("a CFOP OLL gets its case from the F2L-solved position and is judged against the shortest reference alg", async () => {
  const def = cfop as unknown as MethodDef;
  const { name, alg } = SETS.oll.entries.find((e) => e.name === "OLL 45")!;
  const moves = quarters(alg);
  const base = { at: 1, time: moves.length * 100, method: "cfop", lastLayer: "oll-pll", orientation: "", scramble: new Alg(alg).invert().toString(), moves };
  const phases = (await segment(base, stepsFor(def, "oll-pll")))!;
  const cases = (await findCases({ ...base, phases }, def, async (s) => SETS[s as keyof typeof SETS].entries))!;
  const oll = phases.findIndex((p) => p.name === "OLL");
  expect(cases[oll]?.name).toBe(name);
  expect(cases[oll]?.best.htm).toBeLessThanOrEqual(alg.split(" ").length);
  expect(grade(alg.split(" ").length, cases[oll]!.best.htm)).toBe("good");
});
