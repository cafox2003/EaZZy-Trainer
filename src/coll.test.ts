import { expect, test } from "vitest";
import { Alg } from "cubing/alg";
import { cube3x3x3 } from "cubing/puzzles";
import collText from "../public/data/algs/coll.txt?raw";
import { parseAlgs } from "./data";
import { holds, resolve } from "./segment";

const entries = parseAlgs(collText);
const AUF = ["", "U", "U2", "U'"];

test("coll.txt has 40 named cases, each with at least one alg", () => {
  const names = new Set(entries.map((e) => e.name));
  expect(names.size).toBe(40);
  expect(entries.length).toBeGreaterThanOrEqual(40);
});

test("every alg keeps F2L and edge orientation and solves the corners; same-named algs are one case, different names differ", async () => {
  const solved = (await cube3x3x3.kpuzzle()).defaultPattern();
  const f2l = resolve(solved, [{ orbit: "EDGES", out: ["U"] }, { orbit: "CORNERS", out: ["U"] }]);
  const eo = resolve(solved, [{ orbit: "EDGES", only: "orientation" }]);
  const corners = resolve(solved, [{ orbit: "CORNERS" }]);

  // A case is identified by its corner state, ignoring AUF before and after the alg.
  const classOf = (alg: string) => {
    const inv = new Alg(alg).invert().toString();
    return AUF.flatMap((a) => AUF.map((b) => JSON.stringify(solved.applyAlg(`${a} ${inv} ${b}`).patternData.CORNERS))).sort()[0];
  };

  const byName = new Map<string, string>();
  for (const { name, alg } of entries) {
    const effect = solved.applyAlg(alg);
    expect(holds(solved, effect, f2l), `${name}: ${alg} keeps F2L`).toBe(true);
    expect(holds(solved, effect, eo), `${name}: ${alg} keeps EO`).toBe(true);
    const caseState = solved.applyAlg(new Alg(alg).invert());
    expect(AUF.some((u) => holds(solved, caseState.applyAlg(alg).applyAlg(u), corners)), `${name}: ${alg} solves corners`).toBe(true);
    expect(AUF.some((u) => holds(solved, caseState.applyAlg(u), corners)), `${name} is not already solved`).toBe(false);

    const c = classOf(alg);
    expect(byName.get(name) ?? c, `${name}: ${alg} matches the case's other algs`).toBe(c);
    byName.set(name, c);
  }
  expect(new Set(byName.values()).size, "40 distinct cases").toBe(40);
});

test("identifyCase finds every alg's case from the position it solves, under any U turn before it", async () => {
  const { identifyCase } = await import("./cases");
  const solved = (await cube3x3x3.kpuzzle()).defaultPattern();
  for (const { name, alg } of entries) {
    for (const pre of AUF) {
      const state = solved.applyAlg(`${pre} ${new Alg(alg).invert()}`);
      expect(identifyCase(state, solved, solved, entries)?.name, `${name}: ${alg} after ${pre || "no AUF"}`).toBe(name);
    }
  }
  expect(identifyCase(solved.applyAlg("U"), solved, solved, entries)).toBeNull(); // corners already solved: nothing to look up
});

test("findCases names the COLL case a real ZZ solve started that phase with", async () => {
  const { findCases } = await import("./cases");
  const { segment, stepsFor } = await import("./segment");
  const zz = (await import("../public/data/methods/zz.json")).default as unknown as import("./types").MethodDef;
  const { name, alg } = entries.find((e) => e.name === "Pi 2")!;
  // the position this alg solves, then the alg itself as quarter turns
  const moves = new Alg(alg).toString().split(" ").flatMap((m) => (m.includes("2") ? [m[0], m[0]] : [m])).map((move, i) => ({ move, t: (i + 1) * 100 }));
  const base = { at: 1, time: moves.length * 100, method: "zz", lastLayer: "coll-epll", orientation: "", scramble: new Alg(alg).invert().toString(), moves };
  const phases = (await segment(base, stepsFor(zz, "coll-epll")))!;
  const cases = (await findCases({ ...base, phases }, zz, async () => entries))!;
  const coll = phases.findIndex((p) => p.name === "COLL");
  expect(cases[coll]?.name).toBe(name);
  expect(cases[coll]?.algs).toContain(alg);
  expect(cases.filter(Boolean)).toHaveLength(1);
});
