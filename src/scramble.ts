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
    if (this.wrong.length) return this.pushWrong(f, d);
    const exp = this.steps[this.idx];
    const ok = exp && exp.f === f && (exp.d === 0 || exp.d === d || (exp.d === "same" && this.dirs[this.idx - 1] === d));
    if (ok) this.dirs[this.idx++] = d;
    else if (this.idx > 0 && this.steps[this.idx - 1].f === f && this.dirs[this.idx - 1] === -d) this.idx--;
    else this.pushWrong(f, d);
  }

  // Merge the trailing run of the same face by net quarter turns, so U U and U' U' (either way round) cancel a U2.
  private pushWrong(f: string, d: Dir) {
    this.wrong.push({ f, d });
    let start = this.wrong.length;
    while (start > 0 && this.wrong[start - 1].f === f) start--;
    const net = (((this.wrong.slice(start).reduce((n, t) => n + t.d, 0) % 4) + 4) % 4);
    const turns: Turn[] = net === 0 ? [] : net === 1 ? [{ f, d: 1 }] : net === 2 ? [{ f, d: 1 }, { f, d: 1 }] : [{ f, d: -1 }];
    this.wrong.splice(start, this.wrong.length - start, ...turns);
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
