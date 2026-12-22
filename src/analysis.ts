import { rateCross, type CrossRec } from "./eocross";
import { findCases, type CaseInfo } from "./cases";
import { recommend, type PairRec } from "./recommend";
import type { MethodDef, Solve } from "./types";

export interface Analysis {
  recs: (PairRec | null)[] | null; // F2L pair gradings, per phase
  cases: (CaseInfo | null)[] | null; // alg-set cases (COLL, PLL, ...), per phase
  cross: (CrossRec | null)[] | null; // EOCross / Cross rating, per phase
}

const cache = new Map<number, Promise<Analysis>>(); // per solve, so opening a solve again (or the trainer reading it first) costs nothing

export function analyse(solve: Solve, def: MethodDef): Promise<Analysis> {
  let a = cache.get(solve.at);
  if (!a) {
    a = Promise.all([recommend(solve, def).catch(() => null), findCases(solve, def).catch(() => null), rateCross(solve, def).catch(() => null)]).then(([recs, cases, cross]) => ({ recs, cases, cross }));
    cache.set(solve.at, a);
  }
  return a;
}
