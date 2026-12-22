import { Alg } from "cubing/alg";
import type { KPattern } from "cubing/kpuzzle";
import type { Analysis } from "./analysis";
import { coalesceMoves, isFaceAlg, moveCount } from "./moves";
import { grade, type F2LCase, type Grade } from "./recommend";
import { resolve, type Resolved } from "./segment";
import type { Solve, Step } from "./types";

export type AlgSolves = "corners" | "all" | "orientation";

/** What finishing each alg set's cases means (the same meaning as `solves` in the method files). */
export const SET_GOAL: Record<string, AlgSolves> = { coll: "corners", pll: "all", epll: "all", oll: "orientation" };

export interface Attempt { at: number; time: number; htm: number; grade: Grade; peeked: boolean }
interface Base { id: string; label: string; added: number; source: "auto" | "manual"; attempts: Attempt[] }
export interface AlgItem extends Base { kind: "alg"; set: string; name: string; solves: AlgSolves; algs: string[] }
export interface F2LItem extends Base { kind: "f2l"; pair: string; setup: string; solution: string; solutionHtm: number; goal: F2LCase["goal"]; kept: string[] }
export type Item = AlgItem | F2LItem;

export interface TrainerSettings {
  autoAdd: "off" | "blunder" | "inaccurate"; // which gradings put a case in the trainer
  algs: boolean; // include alg cases (COLL, PLL, ...)
  f2l: boolean; // include F2L pairs
  reps: number; // times in a row each case is drilled
  randomAuf: boolean; // alg cases start with a random U turn so the case is recognised, not memorised
  order: "weakest" | "random" | "added";
  showAlg: boolean; // the alg is on screen during a rep (a rep with it showing does not count towards learned)
}

export interface TrainerState { items: Item[]; dismissed: string[]; settings: TrainerSettings }

export const defaultTrainer = (): TrainerState => ({
  items: [],
  dismissed: [],
  settings: { autoAdd: "inaccurate", algs: true, f2l: true, reps: 3, randomAuf: true, order: "weakest", showAlg: true },
});

const KEEP_ATTEMPTS = 20;
const STREAK = 3; // this many clean attempts in a row and a case counts as learned

// ---- what goes in --------------------------------------------------------------------------------------------------

const isBad = (g: Grade | null | undefined, level: TrainerSettings["autoAdd"]) =>
  level !== "off" && (g === "blunder" || (level === "inaccurate" && g === "inaccurate"));

/** Cases from this solve that are graded badly enough to practise. */
export function suggestItems(solve: Solve, steps: Step[], a: Analysis, s: TrainerSettings): Item[] {
  if (!solve.phases || s.autoAdd === "off") return [];
  const out: Item[] = [];
  let from = 0;
  solve.phases.forEach((p, i) => {
    const mine = solve.moves.slice(from, (from += p.moves)).map((m) => m.move);
    const rec = a.recs?.[i], kase = a.cases?.[i], algs = steps[p.group ?? -1]?.algs;
    const base = { added: Date.now(), source: "auto" as const, attempts: [] };

    if (s.f2l && rec?.case && rec.best && isBad(rec.grade, s.autoAdd)) {
      out.push({ ...base, id: rec.case.key, kind: "f2l", label: `F2L ${rec.pair}`, pair: rec.pair, setup: rec.case.setup, solution: rec.case.solution, solutionHtm: rec.best.htm, goal: rec.case.goal, kept: rec.case.kept });
    }
    if (s.algs && kase && algs && isBad(grade(coalesceMoves(mine).length, kase.best.htm), s.autoAdd)) {
      out.push(algItem(algs.set, kase.name, kase.algs, algs.solves, "auto"));
    }
  });
  return out;
}

export function algItem(set: string, name: string, algs: string[], solves: AlgSolves = SET_GOAL[set], source: Item["source"] = "manual"): AlgItem {
  return { id: `${set}:${name}`, kind: "alg", label: `${set.toUpperCase()} ${name}`, added: Date.now(), source, attempts: [], set, name, solves, algs };
}

/** Adds items that are not already there and have not been dismissed. */
export function addItems(state: TrainerState, items: Item[]): TrainerState {
  const have = new Set([...state.items.map((i) => i.id), ...state.dismissed]);
  const fresh = items.filter((i, k) => !have.has(i.id) && items.findIndex((j) => j.id === i.id) === k);
  return fresh.length ? { ...state, items: [...state.items, ...fresh] } : state;
}

/** Removing a case also dismisses it, so it is never added again. */
export const removeItem = (state: TrainerState, id: string): TrainerState => ({
  ...state,
  items: state.items.filter((i) => i.id !== id),
  dismissed: state.dismissed.includes(id) ? state.dismissed : [...state.dismissed, id],
});

export const restoreDismissed = (state: TrainerState): TrainerState => ({ ...state, dismissed: [] });

export const recordAttempt = (state: TrainerState, id: string, a: Attempt): TrainerState => ({
  ...state,
  items: state.items.map((i) => (i.id === id ? { ...i, attempts: [...i.attempts, a].slice(-KEEP_ATTEMPTS) } : i)),
});

// ---- what to practise next -----------------------------------------------------------------------------------------

const clean = (a: Attempt) => !a.peeked && (a.grade === "brilliant" || a.grade === "good");

export const isLearned = (i: Item) => i.attempts.length >= STREAK && i.attempts.slice(-STREAK).every(clean);

/** Higher = needs more work. Unseen cases come first, learned ones last. */
export function weakness(i: Item): number {
  const recent = i.attempts.slice(-5);
  if (!recent.length) return 2;
  return recent.filter((a) => !clean(a)).length / recent.length - (isLearned(i) ? 1 : 0);
}

export function pickNext(state: TrainerState, currentId?: string, rnd: () => number = Math.random): Item | null {
  const { items, settings } = state;
  if (!items.length) return null;
  const others = items.filter((i) => i.id !== currentId);
  const pool = others.length ? others : items;
  if (settings.order === "added") {
    const at = items.findIndex((i) => i.id === currentId);
    return items[(at + 1) % items.length];
  }
  if (settings.order === "random") return pool[Math.floor(rnd() * pool.length)];
  const top = Math.max(...pool.map(weakness));
  const best = pool.filter((i) => weakness(i) === top);
  return best[Math.floor(rnd() * best.length)];
}

// ---- one rep -------------------------------------------------------------------------------------------------------

export interface Drill {
  setup: string; // position the cube starts in, in the solving orientation
  view: string; // the same, as the 3D view needs it (turned to the solving orientation first)
  solution: string; // a way to solve it
  expected: number; // moves that solution takes, for grading
  goal: Resolved[];
  ref: KPattern; // a solved cube in the solving orientation
  start: KPattern;
}

const AUFS = ["", "U", "U'", "U2"];
const inverseAuf = (a: string) => (a === "U" ? "U'" : a === "U'" ? "U" : a);

// A smart cube can only report face turns, so prefer a reference alg made of those.
const plainest = (algs: string[]) => [...algs].sort((a, b) => Number(!isFaceAlg(a)) - Number(!isFaceAlg(b)) || moveCount(a) - moveCount(b))[0];

export function buildDrill(solved: KPattern, item: Item, rotation: string, randomAuf: boolean, rnd: () => number = Math.random): Drill {
  let setup: string, solution: string, expected: number, goal: Resolved[];
  if (item.kind === "f2l") {
    ({ setup, solution } = item);
    expected = item.solutionHtm;
    goal = [{ c: { orbit: "EDGES" }, s: item.goal.edges }, { c: { orbit: "CORNERS" }, s: item.goal.corners }];
  } else {
    const alg = plainest(item.algs);
    const auf = randomAuf ? AUFS[Math.floor(rnd() * AUFS.length)] : "";
    setup = `${new Alg(alg).invert()} ${auf}`.trim(); // the case, then a U turn the solver has to undo first
    solution = `${inverseAuf(auf)} ${alg}`.trim();
    expected = moveCount(alg) + (auf ? 1 : 0);
    goal = resolve(solved, item.solves === "all" ? [{ orbit: "EDGES" }, { orbit: "CORNERS" }]
      : item.solves === "corners" ? [{ orbit: "CORNERS" }]
      : [{ orbit: "EDGES", only: "orientation" }, { orbit: "CORNERS", only: "orientation" }]);
  }
  const view = `${rotation} ${setup}`.trim();
  return { setup, view, solution, expected, goal, ref: solved.applyAlg(rotation), start: solved.applyAlg(view) };
}

/** What the UI needs to read and change the trainer's state. */
export interface TrainerHandle { state: TrainerState; update: (f: (t: TrainerState) => TrainerState) => void }
