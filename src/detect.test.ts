import { expect, test } from "vitest";
import { Alg } from "cubing/alg";
import zz from "../public/data/methods/zz.json";
import cfop from "../public/data/methods/cfop.json";
import colltxt from "../public/data/algs/coll.txt?raw";
import plltxt from "../public/data/algs/pll.txt?raw";
import { parseAlgs } from "./data";
import { detectLastLayer } from "./detect";
import type { MethodDef } from "./types";

const first = (txt: string, name: string) => parseAlgs(txt).find((e) => e.name === name)!.alg;
// the user does `a`, then `b`, from a cube that is solved except for the last layer
const solve = (a: string, b: string) => ({
  scramble: new Alg(`${a} ${b}`).invert().toString(), orientation: "",
  moves: `${a} ${b}`.split(" ").flatMap((m) => (m.endsWith("2") ? [m[0], m[0]] : [m])).map((move, i) => ({ move, t: (i + 1) * 100 })),
});

test("COLL then EPLL and OLL then PLL are told apart by what the first alg leaves", async () => {
  const def = zz as unknown as MethodDef;
  expect(await detectLastLayer(solve(first(colltxt, "Pi 2"), first(plltxt, "Ua")), def)).toBe("coll-epll");
  expect(await detectLastLayer(solve("R U R' U R U2 R'", "R U R' U' R' F R2 U' R' U' R U R' F'"), def)).toBe("oll-pll");
});

test("it stays out of it when it cannot tell", async () => {
  const def = zz as unknown as MethodDef;
  expect(await detectLastLayer(solve("R U R' U'", "R U R' U'"), { ...def, lastLayer: { ...def.lastLayer, options: {} } })).toBeNull();
  expect(await detectLastLayer(solve(first(plltxt, "Ua"), "U"), def)).toBeNull(); // no separate orientation step
  expect(await detectLastLayer(solve("R U R' U R U2 R'", "R U R' U' R' F R2 U' R' U' R U R' F'"), cfop as unknown as MethodDef)).toBeNull(); // CFOP has no COLL option
});
