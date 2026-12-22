import { parseScramble } from "./scramble";

// An alg with the moves already made marked, and the undo moves if the last one was wrong.
export function Scramble({ text, phase, idx, undo }: { text: string; phase: string; idx: number; undo: string[] }) {
  if (phase === "scrambling" && undo.length)
    return <div className="scramble wrong">Wrong move. Undo with: <b>{undo.join(" ")}</b></div>;
  const { tokens, ends } = parseScramble(text);
  const done = phase === "scrambling" ? idx : Infinity;
  return (
    <div className="scramble">
      {tokens.map((t, i) => {
        const start = i ? ends[i - 1] : 0;
        const cls = done >= ends[i] ? "done" : done > start ? "part" : done === start ? "next" : "";
        return <span key={i} className={cls}>{t} </span>;
      })}
    </div>
  );
}
