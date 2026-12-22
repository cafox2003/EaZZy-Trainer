import { expect, test } from "vitest";
import { invertRotation, remapMove, rotationString } from "./orientation";

test("no rotation is identity", () => expect(remapMove("R'", "")).toBe("R'"));
test("x: body F is on top", () => expect(remapMove("F", "x")).toBe("U"));
test("y: body F is on the left, modifier kept", () => expect(remapMove("F'", "y")).toBe("L'"));
test("x' undoes x", () => expect(remapMove(remapMove("D", "x"), "x'")).toBe("D"));
test("x2 y composes in order", () => {
  // x2: F->B ; then y: B->R
  expect(remapMove("F", "x2 y")).toBe("R");
});
test("rotationString drops empties", () => expect(rotationString("", "y2")).toBe("y2"));

test("invertRotation reverses order and inverts each turn", () => expect(invertRotation("x2 y'")).toBe("y x2"));
