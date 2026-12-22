/** Quarter turns -> readable notation: ["R","R","U'"] -> ["R2","U'"]. */
export function compressMoves(moves: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < moves.length; i++) {
    if (moves[i + 1] === moves[i] && !moves[i].endsWith("2")) { out.push(`${moves[i][0]}2`); i++; }
    else out.push(moves[i]);
  }
  return out;
}
