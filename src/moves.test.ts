import { expect, test } from "vitest";
import { coalesceMoves, compressMoves, moveCount } from "./moves";

test("pairs of identical quarter turns become half turns", () => {
  expect(compressMoves(["R", "R", "U'", "U'", "F"])).toEqual(["R2", "U2", "F"]);
});
test("opposite turns are left alone", () => expect(compressMoves(["R", "R'"])).toEqual(["R", "R'"]));

test("coalesceMoves cancels redundant turns", () => {
  expect(coalesceMoves(["R", "R'"])).toEqual([]);
  expect(coalesceMoves(["R", "R", "R"])).toEqual(["R'"]);
  expect(coalesceMoves(["R", "R"])).toEqual(["R2"]);
  expect(coalesceMoves(["R", "L", "R'"])).toEqual(["L"]); // R and L turn independently
  expect(coalesceMoves(["R", "U", "R'"])).toEqual(["R", "U", "R'"]); // U in between: nothing cancels
  expect(coalesceMoves(["U", "U", "D", "U"])).toEqual(["U'", "D"]);
  expect(coalesceMoves(["R", "U", "U'", "R'"])).toEqual([]); // cancelling U U' brings the R turns together
});

test("slice moves count as the two face turns a smart cube reports", () => {
  expect(moveCount("M2 U M' U2 M U M2")).toBe(2 + 1 + 2 + 1 + 2 + 1 + 2);
  expect(moveCount("x R U2 R'")).toBe(3);
});
