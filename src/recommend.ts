import { Alg } from "cubing/alg";
import type { KPattern } from "cubing/kpuzzle";
import { coalesceMoves } from "./moves";
import { holds, replay, resolve, stepsFor } from "./segment";
import type { Cond, MethodDef, Solve } from "./types";

export type Grade = "brilliant" | "good" | "inaccurate" | "blunder";

/** How the user's move count compares with the shortest solution for the same pair. */
export const grade = (user: number, best: number): Grade =>
  user < best ? "brilliant" : user - best <= 2 ? "good" : user - best <= 5 ? "inaccurate" : "blunder";

/** An F2L position, in enough detail to set it up on a virtual cube and to tell when it has been solved. */
export interface F2LCase {
  key: string; // identifies the position: which pair, where its pieces are, which pairs were already in
  setup: string; // alg that produces the position from a solved cube
  solution: string; // the shortest solution found
  goal: { edges: number[]; corners: number[] }; // home slots that must be in place when it is solved
  kept: string[]; // pairs that were already solved
}

export interface PairRec {
  pair: string; // the pair the user solved in this phase
  htm: number; // user's moves in this phase after redundant turns cancel (R R' is nothing), half turns counted once
  best: { alg: string; htm: number } | null; // shortest solution of that same pair; null if none within the limits
  grade: Grade | null;
  case: F2LCase | null; // present when a solution was found
}

const FACES = "UDLRFB";
const AXIS = [0, 0, 1, 1, 2, 2];
const MAX_DEPTH = 10;
const BUDGET = 2_000_000; // search nodes per query, so a hard case cannot freeze the page
const BUDGET_ALL_FACES = 1_000_000; // with all six faces (18 moves) a node costs the same but the tree is wider: about 0.8 s at most; the hardest of ~900 CFOP pairs tried needed 0.73M

// Piece state = position * orientations + orientation. Edges and corners both have 24 states.
const ORBITS = { EDGES: 2, CORNERS: 3 } as const;
const N_STATES = 24;

export interface Mv { name: string; face: number; next: { EDGES: Int16Array; CORNERS: Int16Array } }

export function buildMoves(solved: KPattern, names: string[]): Mv[] {
  return names.map((name) => {
    const next = {} as Mv["next"];
    for (const orbit of ["EDGES", "CORNERS"] as const) {
      const mod = ORBITS[orbit];
      const d = solved.applyMove(name).patternData[orbit];
      const table = new Int16Array(N_STATES);
      d.pieces.forEach((from, to) => { // the piece in slot `from` goes to slot `to`
        for (let o = 0; o < mod; o++) table[from * mod + o] = to * mod + ((o + d.orientation[to]) % mod);
      });
      next[orbit] = table;
    }
    return { name, face: FACES.indexOf(name[0]), next };
  });
}

/** Distance of every piece state (or pair of states) from its goal, over a move set that is closed under inverses. */
function distances(goal: number, size: number, step: (s: number, m: Mv) => number, moves: Mv[]) {
  const dist = new Uint8Array(size).fill(255);
  dist[goal] = 0;
  for (let queue = [goal]; queue.length; ) {
    const nextQ: number[] = [];
    for (const s of queue) for (const m of moves) {
      const t = step(s, m);
      if (dist[t] === 255) { dist[t] = dist[s] + 1; nextQ.push(t); }
    }
    queue = nextQ;
  }
  return dist;
}

interface Tracked { edges: number[]; corners: number[] } // home slots that must end up solved

/** Shortest move list (within `moves`) that ends with every tracked piece home; the first edge/corner are the target pair. */
function shortest(solved: KPattern, ref: KPattern, start: KPattern, tr: Tracked, moves: Mv[]): string[] | null {
  const orbitInfo = (orbit: "EDGES" | "CORNERS", slots: number[]) => {
    const mod = ORBITS[orbit], r = ref.patternData[orbit], s = start.patternData[orbit];
    return {
      goal: slots.map((h) => h * mod + r.orientation[h]),
      state: slots.map((h) => { const i = s.pieces.indexOf(r.pieces[h]); return i * mod + s.orientation[i]; }),
    };
  };
  const e = orbitInfo("EDGES", tr.edges), c = orbitInfo("CORNERS", tr.corners);
  const dE = e.goal.map((g) => distances(g, N_STATES, (s, m) => m.next.EDGES[s], moves));
  const dC = c.goal.map((g) => distances(g, N_STATES, (s, m) => m.next.CORNERS[s], moves));
  const dP = distances(e.goal[0] * N_STATES + c.goal[0], N_STATES * N_STATES,
    (s, m) => m.next.EDGES[Math.floor(s / N_STATES)] * N_STATES + m.next.CORNERS[s % N_STATES], moves);

  const ne = e.state.length, nc = c.state.length;
  const E = Array.from({ length: MAX_DEPTH + 1 }, () => new Int16Array(ne));
  const C = Array.from({ length: MAX_DEPTH + 1 }, () => new Int16Array(nc));
  E[0].set(e.state); C[0].set(c.state);
  const path: Mv[] = [];
  const budget = moves.length > 12 ? BUDGET_ALL_FACES : BUDGET;
  let nodes = 0, over = false;

  const dfs = (g: number, limit: number, lastFace: number): boolean => {
    const es = E[g], cs = C[g];
    let h = dP[es[0] * N_STATES + cs[0]];
    for (let i = 0; i < ne; i++) h = Math.max(h, dE[i][es[i]]);
    for (let i = 0; i < nc; i++) h = Math.max(h, dC[i][cs[i]]);
    if (h === 0) { path.length = g; return true; }
    if (g + h > limit) return false;
    if (++nodes > budget) { over = true; return false; }
    for (const m of moves) {
      // never turn a face twice in a row, and fix an order within an axis so L R and R L are not both tried
      if (lastFace >= 0 && (m.face === lastFace || (AXIS[m.face] === AXIS[lastFace] && m.face < lastFace))) continue;
      for (let i = 0; i < ne; i++) E[g + 1][i] = m.next.EDGES[es[i]];
      for (let i = 0; i < nc; i++) C[g + 1][i] = m.next.CORNERS[cs[i]];
      path[g] = m;
      if (dfs(g + 1, limit, m.face)) return true;
      if (over) return false;
    }
    return false;
  };

  for (let limit = 1; limit <= MAX_DEPTH; limit++) {
    if (dfs(0, limit, -1)) return path.map((m) => m.name);
    if (over) return null;
  }
  return null;
}

const quarterTurns = (faces: string[]) => faces.flatMap((f) => [f, `${f}2`, `${f}'`]);

/** For each F2L pair phase of the solve: what the user did, and the shortest solutions that were available. null elsewhere. */
export async function recommend(solve: Solve, def: MethodDef): Promise<(PairRec | null)[] | null> {
  if (!def.f2lMoves || !solve.phases) return null;
  const steps = stepsFor(def, solve.lastLayer);
  const si = steps.findIndex((s) => s.parts);
  if (si < 0) return null;

  const { solved, ref, states } = await replay(solve);
  const before: { c: Cond; s: number[] }[] = steps.slice(0, si).flatMap((s) => resolve(solved, s.solved ?? []));
  const units = steps[si].parts!.units.map((u) => {
    const conds = resolve(solved, u.solved);
    return { name: u.name, conds, edge: conds.find((x) => x.c.orbit === "EDGES")!.s[0], corner: conds.find((x) => x.c.orbit === "CORNERS")!.s[0] };
  });
  const base = buildMoves(solved, quarterTurns(def.f2lMoves));
  const withFallback = buildMoves(solved, [...quarterTurns(def.f2lMoves), ...(def.f2lFallback ?? [])]);

  const out: (PairRec | null)[] = [];
  let from = 0;
  for (const p of solve.phases) {
    const a = from;
    from += p.moves;
    if (p.group !== si || !p.part || !p.moves) { out.push(null); continue; } // not a pair phase, or the pair was skipped (already solved)
    await new Promise((r) => setTimeout(r)); // let the page breathe between searches

    const start = states[a];
    const solvedAtStart = units.filter((u) => holds(ref, start, u.conds));
    const todo = units.filter((u) => !solvedAtStart.includes(u));

    // pieces that must stay put: the cross (anything before F2L that fixes pieces) and pairs already solved
    const edges = new Set<number>(), corners = new Set<number>();
    for (const { c, s } of before) if (c.only !== "orientation") s.forEach((i) => (c.orbit === "EDGES" ? edges : corners).add(i));
    for (const u of solvedAtStart) { edges.add(u.edge); corners.add(u.corner); }

    // only the pair the user actually solved is judged, never compared with other pairs
    const u = todo.find((x) => x.name === p.pair);
    if (!u) { out.push(null); continue; }
    const tr = { edges: [u.edge, ...[...edges].filter((x) => x !== u.edge)], corners: [u.corner, ...[...corners].filter((x) => x !== u.corner)] };
    const alg = shortest(solved, ref, start, tr, base) ?? shortest(solved, ref, start, tr, withFallback);
    const mine = solve.moves.slice(a, from).map((m) => m.move);
    const htm = coalesceMoves(mine).length;
    const where = (orbit: "EDGES" | "CORNERS", slot: number) => {
      const d = start.patternData[orbit], i = d.pieces.indexOf(ref.patternData[orbit].pieces[slot]);
      return `${i}.${d.orientation[i]}`;
    };
    const kept = solvedAtStart.map((x) => x.name).sort();
    const solution = alg?.join(" ");
    out.push({
      pair: u.name,
      htm,
      best: alg && { alg: alg.join(" "), htm: alg.length },
      grade: alg && grade(htm, alg.length),
      case: solution ? {
        key: `f2l:${u.name}:${where("EDGES", u.edge)}:${where("CORNERS", u.corner)}:${kept.join("+")}`,
        setup: new Alg(solution).invert().toString(),
        solution,
        goal: tr,
        kept,
      } : null,
    });
  }
  return out;
}
