import type { KPattern } from "cubing/kpuzzle";
import { loadAlgs } from "./data";
import { holds, replay, resolve, stepsFor } from "./segment";
import type { MethodDef, Solve } from "./types";

export interface Entry { name: string; alg: string }
export interface CaseInfo { name: string; algs: string[] }

const AUF = ["", "U", "U2", "U'"];

/** The case whose alg solves the corners of `state`, allowing a U turn before and after it. Null if none does. */
export function identifyCase(state: KPattern, ref: KPattern, solved: KPattern, entries: Entry[]): CaseInfo | null {
  const corners = resolve(solved, [{ orbit: "CORNERS" }]);
  for (const { name, alg } of entries) {
    for (const a of AUF) for (const b of AUF) {
      if (holds(ref, state.applyAlg(`${a} ${alg} ${b}`), corners)) return { name, algs: entries.filter((e) => e.name === name).map((e) => e.alg) };
    }
  }
  return null;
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
    const set = steps[p.group ?? -1]?.algs;
    out.push(set && p.moves ? identifyCase(states[from], ref, solved, await loadSet(set)) : null);
    from += p.moves;
  }
  return out;
}
