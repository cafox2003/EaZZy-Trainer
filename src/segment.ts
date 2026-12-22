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

/**
 * Splits a solve into the method's steps. Replays the solve from the scramble, in the orientation it was solved in,
 * and ends each step the first time its conditions (and all earlier ones) hold. Returns null if the replay does not end solved.
 */
export async function segment(solve: Pick<Solve, "scramble" | "orientation" | "moves">, steps: Step[]): Promise<PhaseStat[] | null> {
  const solved = (await cube3x3x3.kpuzzle()).defaultPattern();
  const ref = solved.applyAlg(solve.orientation); // what "solved" looks like in the rotated frame
  const states = [solved.applyAlg(solve.scramble).applyAlg(solve.orientation)];
  for (const { move } of solve.moves) states.push(states[states.length - 1].applyMove(move));
  const n = solve.moves.length;
  if (!states[n].isIdentical(ref)) return null;

  const holds = (p: KPattern, conds: { c: Cond; s: number[] }[]) =>
    conds.every(({ c, s }) => s.every((i) => {
      const d = p.patternData[c.orbit], r = ref.patternData[c.orbit];
      return d.orientation[i] === r.orientation[i] && (c.only === "orientation" || d.pieces[i] === r.pieces[i]);
    }));

  const conds: { c: Cond; s: number[] }[] = [];
  const out: PhaseStat[] = [];
  let from = 0;
  for (const step of steps) {
    for (const c of step.solved ?? []) conds.push({ c, s: slots(solved, c) });
    let end = n;
    if (step.solved) {
      const offsets = step.auf ? ["", "U", "U2", "U'"] : [""];
      end = -1;
      for (let k = from; k <= n && end < 0; k++) if (offsets.some((u) => holds(states[k].applyAlg(u), conds))) end = k;
      if (end < 0) return null;
    }
    const endT = end ? solve.moves[end - 1].t : 0;
    const prevT = from ? solve.moves[from - 1].t : 0;
    out.push({ name: step.name, end: endT, moves: end - from, pause: end > from ? solve.moves[from].t - prevT : 0 });
    from = end;
  }
  return out;
}

export const durations = (phases: PhaseStat[]) => phases.map((p, i) => p.end - (i ? phases[i - 1].end : 0));
