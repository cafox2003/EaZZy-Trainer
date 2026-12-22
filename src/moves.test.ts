import { expect, test } from "vitest";
import { compressMoves } from "./moves";

test("pairs of identical quarter turns become half turns", () => {
  expect(compressMoves(["R", "R", "U'", "U'", "F"])).toEqual(["R2", "U2", "F"]);
});
test("opposite turns are left alone", () => expect(compressMoves(["R", "R'"])).toEqual(["R", "R'"]));
