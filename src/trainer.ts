import { Alg } from "cubing/alg";
import type { KPattern } from "cubing/kpuzzle";
import type { Analysis } from "./analysis";
import { coalesceMoves, compressMoves, isFaceAlg, moveCount } from "./moves";
import { grade, type F2LCase, type Grade, type PairRec } from "./recommend";
import { withSkip } from "./grades";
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

/** Algs the user has actually done for a case (id `set:name`), and how many times. */
export type Mine = Record<string, { alg: string; n: number }[]>;

export interface TrainerState { items: Item[]; dismissed: string[]; settings: TrainerSettings; mine: Mine }

export const defaultTrainer = (): TrainerState => ({
  items: [],
  dismissed: [],
  mine: {},
  settings: { autoAdd: "inaccurate", algs: true, f2l: true, reps: 3, randomAuf: true, order: "weakest", showAlg: true },
});

const KEEP_ATTEMPTS = 20;
const STREAK = 3; // this many clean attempts in a row and a case counts as learned

// ---- what goes in --------------------------------------------------------------------------------------------------

const isBad = (g: Grade | null | undefined, level: TrainerSettings["autoAdd"]) =>
  level !== "off" && (g === "blunder" || (level === "inaccurate" && g === "inaccurate"));

const f2lItemOf = (rec: PairRec, base: { added: number; source: Item["source"]; attempts: Attempt[] }): F2LItem => ({
  ...base, id: rec.case!.key, kind: "f2l", label: `F2L ${rec.pair} #${shortId(rec.case!.key)}`, pair: rec.pair, setup: rec.case!.setup,
  solution: rec.case!.solution, solutionHtm: rec.best!.htm, goal: rec.case!.goal, kept: rec.case!.kept,
});

/** The case behind one step of a solve (an F2L pair or an alg-set case), whatever its grade, ready to be trained. null if the step has none. */
export function caseOfStep(solve: Solve, steps: Step[], a: Analysis, i: number): Item | null {
  const p = solve.phases?.[i];
  if (!p) return null;
  const rec = a.recs?.[i], kase = a.cases?.[i], algs = steps[p.group ?? -1]?.algs;
  if (rec?.case && rec.best) return f2lItemOf(rec, { added: Date.now(), source: "manual", attempts: [] });
  if (kase && algs) return algItem(algs.set, kase.name, kase.algs, algs.solves, "manual");
  return null;
}

/** Cases from this solve that are graded badly enough to practise. */
export function suggestItems(solve: Solve, steps: Step[], a: Analysis, s: TrainerSettings): Item[] {
  if (!solve.phases || s.autoAdd === "off") return [];
  const out: Item[] = [];
  let from = 0;
  solve.phases.forEach((p, i) => {
    const mine = solve.moves.slice(from, (from += p.moves)).map((m) => m.move);
    const rec = a.recs?.[i], kase = a.cases?.[i], algs = steps[p.group ?? -1]?.algs;
    const base = { added: Date.now(), source: "auto" as const, attempts: [] };

    if (s.f2l && rec?.case && rec.best && isBad(withSkip(rec.grade, solve.phases, i), s.autoAdd)) {
      out.push(f2lItemOf(rec, base));
    }
    if (s.algs && kase && algs && isBad(withSkip(grade(coalesceMoves(mine).length, kase.best.htm), solve.phases, i), s.autoAdd)) {
      out.push(algItem(algs.set, kase.name, kase.algs, algs.solves, "auto"));
    }
  });
  return out;
}

const AUF_TURN = /^U[2']?$/;

/**
 * The user's own alg for each alg-set case in this solve: their moves with the U turns around it taken off.
 * Only clean enough solves count (not a blunder), and a repeat of a known alg or a reference alg is no news.
 */
export function minePhases(solve: Solve, steps: Step[], a: Analysis): { id: string; alg: string }[] {
  if (!solve.phases) return [];
  const out: { id: string; alg: string }[] = [];
  let from = 0;
  solve.phases.forEach((p, i) => {
    const mine = solve.moves.slice(from, (from += p.moves)).map((m) => m.move);
    const kase = a.cases?.[i], set = steps[p.group ?? -1]?.algs?.set;
    if (!kase || !set || grade(coalesceMoves(mine).length, kase.best.htm) === "blunder") return;
    const turns = compressMoves(coalesceMoves(mine));
    while (turns.length && AUF_TURN.test(turns[0])) turns.shift();
    while (turns.length && AUF_TURN.test(turns[turns.length - 1])) turns.pop();
    const alg = turns.join(" ");
    if (alg && !kase.algs.includes(alg)) out.push({ id: `${set}:${kase.name}`, alg });
  });
  return out;
}

export function recordMine(state: TrainerState, found: { id: string; alg: string }[]): TrainerState {
  if (!found.length) return state;
  const mine = { ...state.mine };
  for (const { id, alg } of found) {
    const list = (mine[id] ?? []).map((e) => ({ ...e }));
    const hit = list.find((e) => e.alg === alg);
    if (hit) hit.n++; else list.push({ alg, n: 1 });
    mine[id] = list;
  }
  return { ...state, mine };
}

/** A short, stable code for an F2L case, so two cases on the same pair can be told apart. */
export function shortId(key: string): string {
  let h = 5381;
  for (const ch of key) h = (Math.imul(h, 33) + ch.charCodeAt(0)) >>> 0;
  return h.toString(36).toUpperCase().padStart(4, "0").slice(-4);
}

/** What to call an item in the UI. */
export const itemName = (i: Item) => (i.kind === "alg" ? `${i.set.toUpperCase()} ${i.name}` : `F2L ${i.pair} #${shortId(i.id)}`);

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

/** Ask the trainer to start drilling a case (n changes with every ask, so asking for the same case twice works). */
export interface TrainRequest { item: Item; n: number }

/** What the UI needs to read and change the trainer's state. */
export interface TrainerHandle { state: TrainerState; update: (f: (t: TrainerState) => TrainerState) => void }
