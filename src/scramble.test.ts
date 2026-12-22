import { expect, test } from "vitest";
import { Tracker, parseScramble } from "./scramble";

const run = (scr: string, moves: string[]) => {
  const t = new Tracker(parseScramble(scr).steps);
  moves.forEach((m) => t.move(m));
  return t;
};

test("following the scramble advances; half turns accept either direction", () => {
  expect(run("R U2 F'", ["R", "U'", "U'", "F'"]).idx).toBe(4);
});
test("a wrong move gives its inverse to undo, and undoing clears it", () => {
  const t = run("R U", ["R", "L"]);
  expect(t.undo()).toEqual(["L'"]);
  t.move("L'");
  expect(t.wrong).toEqual([]);
  t.move("U");
  expect(t.idx).toBe(2);
});
test("several wrong moves are undone in reverse, doubles merged", () => {
  expect(run("R", ["L", "D"]).undo()).toEqual(["D'", "L'"]);
  expect(run("R", ["L", "L"]).undo()).toEqual(["L2"]);
});
test("undoing a correct move steps progress back", () => {
  expect(run("R U", ["R", "R'"]).idx).toBe(0);
});
test("token ends mark where each move finishes", () => {
  expect(parseScramble("R U2 F").ends).toEqual([1, 3, 4]);
});
test("a wrong double turn is undone by a double turn in either direction", () => {
  expect(run("R", ["U", "U"]).undo()).toEqual(["U2"]);
  expect(run("R", ["U", "U", "U", "U"]).wrong).toEqual([]);
  expect(run("R", ["U", "U", "U'", "U'"]).wrong).toEqual([]);
  expect(run("R", ["U", "U", "U'"]).undo()).toEqual(["U'"]);
});
