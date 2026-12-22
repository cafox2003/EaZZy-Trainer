import type { KPattern } from "cubing/kpuzzle";
import { loadAlgs } from "./data";
import { holds, replay, resolve, stepsFor } from "./segment";
import type { Cond, MethodDef, Solve } from "./types";

export interface Entry { name: string; alg: string }
export interface CaseInfo {
  name: string;
  algs: string[]; // every reference alg of the case
  best: { alg: string; htm: number }; // shortest reference alg for this position, with the U turns it needs before and after
}

const AUF = ["", "U", "U2", "U'"];

// Half turns count once; whole-cube rotations are free.
const moveCount = (alg: string) => alg.split(/\s+/).filter((m) => m && !/^[xyz]/.test(m)).length;

/**
 * The case whose alg finishes `state` (corners only, or the whole cube, or just the last layer's orientation), allowing a U turn before and after it.
 * Null if no alg does, e.g. when the position is already solved.
 */
export function identifyCase(state: KPattern, ref: KPattern, solved: KPattern, entries: Entry[], solves: "corners" | "all" | "orientation" = "corners"): CaseInfo | null {
  const goals: Record<typeof solves, Cond[]> = {
    all: [{ orbit: "EDGES" }, { orbit: "CORNERS" }],
    corners: [{ orbit: "CORNERS" }],
    // OLL: every last-layer piece oriented (in any order), F2L untouched
    orientation: [{ orbit: "EDGES", out: ["U"] }, { orbit: "CORNERS", out: ["U"] }, { orbit: "EDGES", any: ["U"], only: "orientation" }, { orbit: "CORNERS", any: ["U"], only: "orientation" }],
  };
  const goal = resolve(solved, goals[solves]);
  const fits = (alg: string, a: string, b: string) => holds(ref, state.applyAlg(`${a} ${alg} ${b}`), goal);
  const first = entries.find((e) => AUF.some((a) => AUF.some((b) => fits(e.alg, a, b))));
  if (!first) return null;

  const same = entries.filter((e) => e.name === first.name);
  let best: CaseInfo["best"] | null = null;
  for (const { alg } of same) for (const a of AUF) for (const b of AUF) {
    if (!fits(alg, a, b)) continue;
    const htm = moveCount(alg) + (a ? 1 : 0) + (b ? 1 : 0);
    if (!best || htm < best.htm) best = { alg: [a, alg, b].filter(Boolean).join(" "), htm };
  }
  return { name: first.name, algs: same.map((e) => e.alg), best: best! };
}

const sets = new Map<string, Promise<Entry[]>>();
const load = (set: string) => sets.get(set) ?? sets.set(set, loadAlgs(set)).get(set)!;

/** For each phase of the solve whose step names an alg set: the case the user faced at the start of it. null elsewhere. */
export async function findCases(solve: Solve, def: MethodDef, loadSet = load): Promise<(CaseInfo | null)[] | null> {
  if (!solve.phases) return null;
  const steps = stepsFor(def, solve.lastLayer);
  if (!solve.phases.some((p) => steps[p.group ?? -1]?.algs)) return null;
  const { solved, ref, states } = await replay(solve);
  const out: (CaseInfo | null)[] = [];
  let from = 0;
  for (const p of solve.phases) {
    const algs = steps[p.group ?? -1]?.algs;
    out.push(algs && p.moves ? identifyCase(states[from], ref, solved, await loadSet(algs.set), algs.solves) : null);
    from += p.moves;
  }
  return out;
}
