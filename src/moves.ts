/** Quarter turns -> readable notation: ["R","R","U'"] -> ["R2","U'"]. */
export function compressMoves(moves: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < moves.length; i++) {
    if (moves[i + 1] === moves[i] && !moves[i].endsWith("2")) { out.push(`${moves[i][0]}2`); i++; }
    else out.push(moves[i]);
  }
  return out;
}

const AXIS: Record<string, number> = { U: 0, D: 0, L: 1, R: 1, F: 2, B: 2 };

/**
 * What a list of quarter turns amounts to once redundant turns cancel: R R' is nothing, R R R is R', and R L R' is L.
 * Used for grading, so backtracking is not held against the solver; the raw list is still what happened.
 */
export function coalesceMoves(moves: string[]): string[] {
  // cancelling one block can make its neighbours adjacent (R U U' R'), so repeat until nothing changes
  for (let cur = moves; ; ) {
    const next = coalescePass(cur);
    if (next.length === cur.length) return next;
    cur = next;
  }
}

function coalescePass(moves: string[]): string[] {
  const out: string[] = [];
  let axis = -1, block = new Map<string, number>();
  const flush = () => {
    for (const [face, n] of block) {
      const q = ((n % 4) + 4) % 4;
      if (q) out.push(q === 2 ? `${face}2` : q === 1 ? face : `${face}'`);
    }
    block = new Map();
  };
  for (const m of moves) {
    if (AXIS[m[0]] !== axis) { flush(); axis = AXIS[m[0]]; }
    block.set(m[0], (block.get(m[0]) ?? 0) + (m.endsWith("'") ? -1 : m.endsWith("2") ? 2 : 1));
  }
  flush();
  return out;
}

/**
 * Moves in an alg as the smart cube reports them: half turns once, whole-cube rotations not at all.
 * The cube has no slice sensors, so M (and E, S) arrive as two face turns (M2 = R2 L2) and count twice;
 * that is what a solver doing the alg gets graded on.
 */
export const moveCount = (alg: string) =>
  alg.split(/\s+/).reduce((n, m) => n + (!m || /^[xyz]/.test(m) ? 0 : /^[MES]/.test(m) ? 2 : 1), 0);

/** Only quarter and half turns of the six faces, i.e. something a smart cube can report move by move. */
export const isFaceAlg = (alg: string) => /^[UDLRFB]['2]?(\s+[UDLRFB]['2]?)*$/.test(alg.trim());
