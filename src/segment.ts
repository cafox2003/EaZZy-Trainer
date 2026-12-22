import { cube3x3x3 } from "cubing/puzzles";
import type { KPattern } from "cubing/kpuzzle";
import type { Cond, MethodDef, PhaseStat, Solve, Step } from "./types";

export const stepsFor = (def: MethodDef, ll: string): Step[] => [...def.phases, ...(def.lastLayer.options[ll] ?? [])];

const moved = (solved: KPattern, move: string, orbit: Cond["orbit"]) => {
  const d = solved.applyMove(move).patternData[orbit];
  return new Set(d.pieces.flatMap((p, i) => (p !== i || d.orientation[i] !== 0 ? [i] : [])));
};

function slots(solved: KPattern, c: Cond): number[] {
  let s = new Set(solved.patternData[c.orbit].pieces.map((_, i) => i));
  if (c.any) { const u = new Set(c.any.flatMap((m) => [...moved(solved, m, c.orbit)])); s = new Set([...s].filter((i) => u.has(i))); }
  for (const m of c.all ?? []) { const a = moved(solved, m, c.orbit); s = new Set([...s].filter((i) => a.has(i))); }
  for (const m of c.out ?? []) { const a = moved(solved, m, c.orbit); s = new Set([...s].filter((i) => !a.has(i))); }
  return [...s];
}

export interface Resolved { c: Cond; s: number[] }
export const resolve = (solved: KPattern, conds: Cond[]): Resolved[] => conds.map((c) => ({ c, s: slots(solved, c) }));

/** Whether `p` satisfies every condition, judged against `ref` (a solved cube in the same orientation as `p`). */
export const holds = (ref: KPattern, p: KPattern, conds: Resolved[]) =>
  conds.every(({ c, s }) => s.every((i) => {
    const d = p.patternData[c.orbit], r = ref.patternData[c.orbit];
    return d.orientation[i] === r.orientation[i] && (c.only === "orientation" || d.pieces[i] === r.pieces[i]);
  }));

/** Every cube state of a solve, in the frame the user saw. states[k] = after k moves. */
export async function replay(solve: Pick<Solve, "scramble" | "orientation" | "moves">) {
  const solved = (await cube3x3x3.kpuzzle()).defaultPattern();
  const ref = solved.applyAlg(solve.orientation); // what "solved" looks like in the rotated frame
  const states = [solved.applyAlg(solve.scramble).applyAlg(solve.orientation)];
  for (const { move } of solve.moves) states.push(states[states.length - 1].applyMove(move));
  return { solved, ref, states };
}

/**
 * Splits a solve into the method's steps. Replays the solve from the scramble, in the orientation it was solved in,
 * and ends each step the first time its conditions (and all earlier ones) hold. Returns null if the replay does not end solved.
 */
export async function segment(solve: Pick<Solve, "scramble" | "orientation" | "moves">, steps: Step[]): Promise<PhaseStat[] | null> {
  const { solved, ref, states } = await replay(solve);
  const n = solve.moves.length;
  if (!states[n].isIdentical(ref)) return null;

  const conds: Resolved[] = [];
  const out: PhaseStat[] = [];
  const emit = (name: string, group: number, part: number | undefined, a: number, b: number, pair?: string) => {
    const at = (k: number) => (k ? solve.moves[k - 1].t : 0);
    out.push({ name, group, ...(part ? { part, pair } : {}), end: at(b), moves: b - a, pause: b > a ? solve.moves[a].t - at(a) : 0 });
  };

  let from = 0;
  for (const [si, step] of steps.entries()) {
    const earlier = [...conds];
    conds.push(...resolve(solved, step.solved ?? []));
    let end = n;
    if (step.solved) {
      const offsets = step.auf ? ["", "U", "U2", "U'"] : [""];
      end = -1;
      for (let k = from; k <= n && end < 0; k++) if (offsets.some((u) => holds(ref, states[k].applyAlg(u), conds))) end = k;
      if (end < 0) return null;
    }
    if (step.parts) {
      // A unit is finished at the first moment the units finished before it are intact, the earlier steps still hold, and a new unit is
      // solved. Counting solved units instead would be fooled by one pair being broken while another is inserted.
      const units = step.parts.units.map((u) => ({ name: u.name, conds: resolve(solved, u.solved) }));
      const done = new Set<string>();
      let prev = from;
      for (let k = 1; k <= units.length; k++) {
        let e = end, fresh: (typeof units)[number] | undefined;
        for (let i = prev; i <= end && !fresh; i++) {
          const s = states[i];
          if (!holds(ref, s, earlier) || units.some((u) => done.has(u.name) && !holds(ref, s, u.conds))) continue;
          fresh = units.find((u) => !done.has(u.name) && holds(ref, s, u.conds));
          if (fresh) e = i;
        }
        fresh ??= units.find((u) => !done.has(u.name))!;
        done.add(fresh.name);
        emit(`${step.name} ${k}`, si, k, prev, e, fresh.name);
        prev = e;
      }
    } else emit(step.name, si, undefined, from, end);
    from = end;
  }
  return out;
}

export const durations = (phases: PhaseStat[]) => phases.map((p, i) => p.end - (i ? phases[i - 1].end : 0));
