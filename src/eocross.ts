import type { KPattern } from "cubing/kpuzzle";
import { coalesceMoves } from "./moves";
import { buildMoves, type Grade, type Mv } from "./recommend";
import { replay, resolve, stepsFor } from "./segment";
import type { MethodDef, Solve } from "./types";

// Rates the first step (EOCross, or Cross) against the shortest solution of it, found by search.

export interface CrossRec {
  htm: number; // the user's moves in this step after redundant turns cancel
  best: { alg: string; htm: number } | null; // null if nothing was found within the limits
  grade: Grade | null;
}

/** More forgiving than for F2L pairs: nobody finds the optimal cross by hand. */
export const crossGrade = (user: number, best: number): Grade =>
  user < best ? "brilliant" : user - best <= 3 ? "good" : user - best <= 6 ? "inaccurate" : "blunder";

const FACES = "UDLRFB";
const AXIS = [0, 0, 1, 1, 2, 2];
const MAX_DEPTH = 11;
const BUDGET = 3_000_000;
const ALL_MOVES = [...FACES].flatMap((f) => [f, `${f}2`, `${f}'`]);
const S = 24; // states of one edge: position * 2 + orientation

interface Tables { crossDist: Uint8Array; eoDist: Uint8Array; eoNext: { perm: Int8Array; flip: Int8Array }[] }
const cache = new Map<string, Tables>(); // per orientation: the goal states depend on it

const encode = (a: number, b: number, c: number, d: number) => ((a * S + b) * S + c) * S + d;
const bfs = (size: number, goal: number, neighbours: (s: number) => number[]) => {
  const dist = new Uint8Array(size).fill(255);
  dist[goal] = 0;
  for (let queue = [goal]; queue.length; ) {
    const next: number[] = [];
    for (const s of queue) for (const t of neighbours(s)) if (dist[t] === 255) { dist[t] = dist[s] + 1; next.push(t); }
    queue = next;
  }
  return dist;
};

function tables(solved: KPattern, ref: KPattern, orientation: string, home: number[], moves: Mv[]): Tables {
  const key = `${orientation}|${home.join(",")}`;
  let t = cache.get(key);
  if (t) return t;
  const r = ref.patternData.EDGES;
  const goal = home.map((h) => h * 2 + r.orientation[h]);
  const crossDist = bfs(S ** 4, encode(goal[0], goal[1], goal[2], goal[3]), (s) => {
    const a = Math.floor(s / S ** 3), b = Math.floor(s / S ** 2) % S, c = Math.floor(s / S) % S, d = s % S;
    return moves.map((m) => encode(m.next.EDGES[a], m.next.EDGES[b], m.next.EDGES[c], m.next.EDGES[d]));
  });
  // orientation of all twelve edges as 12 bits; a move carries bit `from` to bit `to` and may flip it
  const eoNext = moves.map((m) => {
    const d = solved.applyMove(m.name).patternData.EDGES;
    return { perm: Int8Array.from(d.pieces), flip: Int8Array.from(d.orientation) };
  });
  const apply = (v: number, m: { perm: Int8Array; flip: Int8Array }) => {
    let out = 0;
    for (let to = 0; to < 12; to++) out |= (((v >> m.perm[to]) & 1) ^ m.flip[to]) << to;
    return out;
  };
  const goalVec = r.orientation.reduce((v, o, i) => v | (o << i), 0);
  const eoDist = bfs(4096, goalVec, (v) => eoNext.map((m) => apply(v, m)));
  t = { crossDist, eoDist, eoNext };
  cache.set(key, t);
  return t;
}

/** Shortest list of moves that puts the cross edges home (and, with `eo`, orients every edge). null if over the limits. */
export function solveCross(solved: KPattern, ref: KPattern, start: KPattern, home: number[], eo: boolean, orientation = ""): string[] | null {
  const moves = buildMoves(solved, ALL_MOVES);
  const { crossDist, eoDist, eoNext } = tables(solved, ref, orientation, home, moves);
  const r = ref.patternData.EDGES, s = start.patternData.EDGES;
  const stateOf = home.map((h) => { const i = s.pieces.indexOf(r.pieces[h]); return i * 2 + s.orientation[i]; });
  const vecOf = (p: typeof s) => p.orientation.reduce((v, o, i) => v | (o << i), 0);
  const flipTo = eoNext.map(({ perm, flip }) => (v: number) => {
    let out = 0;
    for (let to = 0; to < 12; to++) out |= (((v >> perm[to]) & 1) ^ flip[to]) << to;
    return out;
  });

  const path: Mv[] = [];
  let nodes = 0, over = false;
  const dfs = (cross: number[], vec: number, g: number, limit: number, lastFace: number): boolean => {
    const h = Math.max(crossDist[encode(cross[0], cross[1], cross[2], cross[3])], eo ? eoDist[vec] : 0);
    if (h === 0) { path.length = g; return true; }
    if (g + h > limit) return false;
    if (++nodes > BUDGET) { over = true; return false; }
    for (let k = 0; k < moves.length; k++) {
      const m = moves[k];
      if (lastFace >= 0 && (m.face === lastFace || (AXIS[m.face] === AXIS[lastFace] && m.face < lastFace))) continue;
      path[g] = m;
      if (dfs(cross.map((x) => m.next.EDGES[x]), eo ? flipTo[k](vec) : 0, g + 1, limit, m.face)) return true;
      if (over) return false;
    }
    return false;
  };
  for (let limit = 0; limit <= MAX_DEPTH; limit++) {
    if (dfs(stateOf, eo ? vecOf(s) : 0, 0, limit, -1)) return path.map((m) => m.name);
    if (over) return null;
  }
  return null;
}

/** For the EOCross (or Cross) phase of a solve: what the user did and the shortest way. null for every other phase. */
export async function rateCross(solve: Solve, def: MethodDef): Promise<(CrossRec | null)[] | null> {
  if (!solve.phases) return null;
  const steps = stepsFor(def, solve.lastLayer);
  const { solved, ref, states } = await replay(solve);
  const out: (CrossRec | null)[] = [];
  let from = 0;
  for (const p of solve.phases) {
    const a = from;
    from += p.moves;
    const step = steps[p.group ?? -1];
    if (!p.moves || !step || (p.name !== "EOCross" && p.name !== "Cross")) { out.push(null); continue; }
    const conds = resolve(solved, step.solved ?? []);
    const home = conds.find((x) => x.c.orbit === "EDGES" && x.c.only !== "orientation")?.s;
    if (home?.length !== 4) { out.push(null); continue; }
    await new Promise((r) => setTimeout(r));
    const alg = solveCross(solved, ref, states[a], home, p.name === "EOCross", solve.orientation);
    const htm = coalesceMoves(solve.moves.slice(a, from).map((m) => m.move)).length;
    out.push({ htm, best: alg && { alg: alg.join(" "), htm: alg.length }, grade: alg && crossGrade(htm, alg.length) });
  }
  return out;
}
