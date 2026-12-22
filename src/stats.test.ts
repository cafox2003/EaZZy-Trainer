import { expect, test } from "vitest";
import { ao, formatTime } from "./stats";

test("ao5 drops best and worst", () => expect(ao([1, 10, 2, 3, 4], 5)).toBe(3));
test("ao is null with too few solves", () => expect(ao([1, 2], 5)).toBeNull());
test("formatTime", () => {
  expect(formatTime(12345)).toBe("12.35");
  expect(formatTime(65000)).toBe("1:05.00");
  expect(formatTime(null)).toBe("-");
});
