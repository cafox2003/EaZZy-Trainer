import { expect, test } from "vitest";
import { parseAlgs } from "./data";

test("parseAlgs skips comments and keeps colons in names intact", () => {
  expect(parseAlgs("# c\nT-perm: R U R'\n\n")).toEqual([{ name: "T-perm", alg: "R U R'" }]);
});
