import { expect, test } from "vitest";
import { cube3x3x3 } from "cubing/puzzles";
import { Alg } from "cubing/alg";
import { remapMove } from "./orientation";

test("a scramble hits its target, and its inverse returns to solved", async () => {
  const solved = (await cube3x3x3.kpuzzle()).defaultPattern();
  const scramble = new Alg("R U R' U' F2 D L'");
  const target = solved.applyAlg(scramble);
  expect(target.isIdentical(solved)).toBe(false);
  expect(target.applyAlg(scramble.invert()).isIdentical(solved)).toBe(true);
});

test("a rotated cube's body moves remap back to the scramble frame", async () => {
  const solved = (await cube3x3x3.kpuzzle()).defaultPattern();
  const scramble = ["R", "U", "F'"];
  // with the cube held "x2 y", the body face that user-frame face f turns is the inverse mapping; find it by search
  let p = solved;
  for (const m of scramble) {
    const body = ["U", "D", "F", "B", "L", "R"].find((f) => remapMove(f, "x2 y") === m[0])! + m.slice(1);
    p = p.applyMove(remapMove(body, "x2 y"));
  }
  expect(p.isIdentical(solved.applyAlg(scramble.join(" ")))).toBe(true);
});
