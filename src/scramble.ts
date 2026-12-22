// Follows a user through a scramble one quarter turn at a time (smart cubes report only quarter turns).
type Dir = 1 | -1;
interface Step { f: string; d: Dir | 0 | "same" } // 0 = either way (first half of X2), "same" = second half of X2
interface Turn { f: string; d: Dir }

export function parseScramble(s: string) {
  const tokens = s.split(/\s+/).filter(Boolean);
  const steps: Step[] = [];
  const ends: number[] = []; // steps consumed after each token
  for (const t of tokens) {
    const f = t[0];
    if (t.endsWith("2")) steps.push({ f, d: 0 }, { f, d: "same" });
    else steps.push({ f, d: t.endsWith("'") ? -1 : 1 });
    ends.push(steps.length);
  }
  return { tokens, steps, ends };
}

const toTurn = (m: string): Turn => ({ f: m[0], d: m.endsWith("'") ? -1 : 1 });

export class Tracker {
  idx = 0;
  wrong: Turn[] = [];
  private dirs: Dir[] = [];
  constructor(private steps: Step[]) {}

  move(m: string) {
    const { f, d } = toTurn(m);
    const top = this.wrong[this.wrong.length - 1];
    if (top) {
      if (top.f === f && top.d === -d) this.wrong.pop();
      else this.wrong.push({ f, d });
      return;
    }
    const exp = this.steps[this.idx];
    const ok = exp && exp.f === f && (exp.d === 0 || exp.d === d || (exp.d === "same" && this.dirs[this.idx - 1] === d));
    if (ok) this.dirs[this.idx++] = d;
    else if (this.idx > 0 && this.steps[this.idx - 1].f === f && this.dirs[this.idx - 1] === -d) this.idx--;
    else this.wrong.push({ f, d });
  }

  /** Moves that undo the wrong turns, e.g. ["R2", "U'"]. */
  undo(): string[] {
    const inv = this.wrong.map(({ f, d }) => ({ f, d: -d })).reverse();
    const out: string[] = [];
    for (let i = 0; i < inv.length; i++) {
      const { f, d } = inv[i];
      if (inv[i + 1]?.f === f && inv[i + 1].d === d) { out.push(`${f}2`); i++; }
      else out.push(f + (d < 0 ? "'" : ""));
    }
    return out;
  }
}
