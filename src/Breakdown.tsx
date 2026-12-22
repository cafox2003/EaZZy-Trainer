import { useEffect, useState } from "react";
import { compressMoves } from "./moves";
import { recommend, type PairRec } from "./recommend";
import { Replay } from "./Replay";
import { Section } from "./Section";
import { durations } from "./segment";
import { formatTime } from "./stats";
import type { Storage } from "./storage";
import type { MethodDef, Solve } from "./types";

const tps = (moves: number, ms: number) => (ms ? (moves / (ms / 1000)).toFixed(2) : "-");
const notation = (moves: Solve["moves"]) => compressMoves(moves.map((m) => m.move)).join(" ");

const cache = new Map<number, (PairRec | null)[] | null>(); // recommendations per solve, so reopening a solve is instant

function Recs({ rec }: { rec: PairRec }) {
  const mine = rec.options.find((o) => o.pair === rec.solved);
  const best = rec.options[0];
  return (
    <div className="rec">
      <div>
        {rec.solved ? `Solved ${rec.solved}` : "Pair"} in {rec.htm} moves
        {rec.usedFB && <span className="warn"> · used F/B turns (these break edge orientation)</span>}
        {mine && (mine.htm < rec.htm ? <span className="warn"> · {rec.htm - mine.htm} shorter was possible</span> : <span className="good"> · matched the shortest</span>)}
      </div>
      {rec.options.map((o) => (
        <div key={o.pair} className="mono opt">
          <b>{o.pair}</b> {o.htm} moves{o === best && best.pair !== rec.solved ? " (shortest overall)" : ""}: {o.alg}
        </div>
      ))}
      {rec.unknown.length > 0 && <div className="muted">No short solution found for {rec.unknown.join(", ")}</div>}
    </div>
  );
}

export function Breakdown({ solve, def, history, storage }: { solve: Solve; def?: MethodDef; history: Solve[]; storage: Storage }) {
  const [tab, setTab] = useState<"overview" | "recon">("recon");
  const [recs, setRecs] = useState<(PairRec | null)[] | null | undefined>(undefined); // undefined = still working
  useEffect(() => {
    if (tab !== "recon" || !def?.f2lMoves || !solve.phases) return setRecs(null);
    if (cache.has(solve.at)) return setRecs(cache.get(solve.at));
    let live = true;
    setRecs(undefined);
    recommend(solve, def)
      .catch(() => null)
      .then((r) => { cache.set(solve.at, r); if (live) setRecs(r); });
    return () => { live = false; };
  }, [tab, solve, def]);
  const phases = solve.phases;
  const dur = phases ? durations(phases) : [];
  const same = history.filter((h) => h.phases?.length === phases?.length);
  const avg = (i: number) => same.reduce((a, h) => a + durations(h.phases!)[i], 0) / same.length;
  const avgTotal = history.reduce((a, h) => a + h.time, 0) / history.length;
  let from = 0;
  const parts = (phases ?? []).map((p) => solve.moves.slice(from, (from += p.moves)));

  return (
    <Section id="analysis" title={`Solve analysis · ${formatTime(solve.time)} · ${new Date(solve.at).toLocaleString()}`} storage={storage}>
      <div className="tabs">
        <button className={tab === "recon" ? "on" : ""} onClick={() => setTab("recon")}>Reconstruction</button>
        <button className={tab === "overview" ? "on" : ""} onClick={() => setTab("overview")}>Overview</button>
      </div>

      {!phases && <p className="status">Could not split this solve into phases (the cube may not have started solved).</p>}

      {tab === "overview" && (
        <>
          {phases && (
            <div className="bar">
              {phases.map((p, i) => <div key={p.name} className={`seg c${(p.group ?? i) % 5}`} style={{ flexGrow: Math.max(dur[i], 1) }} title={p.name}>{p.name}</div>)}
            </div>
          )}
          <table>
            <thead><tr><th>Phase</th><th>Time</th><th>%</th><th>Moves</th><th>TPS</th><th>Pause</th><th>Avg time</th></tr></thead>
            <tbody>
              {(phases ?? []).map((p, i) => (
                <tr key={p.name}>
                  <td><span className={`dot c${(p.group ?? i) % 5}`} /> {p.name}</td>
                  <td>{formatTime(dur[i])}</td><td>{Math.round((dur[i] / solve.time) * 100)}%</td>
                  <td>{p.moves}</td><td>{tps(p.moves, dur[i])}</td><td>{formatTime(p.pause)}</td><td>{formatTime(avg(i))}</td>
                </tr>
              ))}
              <tr className="total">
                <td>Total</td><td>{formatTime(solve.time)}</td><td>100%</td>
                <td>{solve.moves.length}</td><td>{tps(solve.moves.length, solve.time)}</td><td /><td>{formatTime(avgTotal)}</td>
              </tr>
            </tbody>
          </table>
        </>
      )}

      {tab === "recon" && (
        <div className="two">
          <div>
            <p className="mono">Scramble: {solve.scramble}{solve.orientation && ` · held ${solve.orientation}`}</p>
            {phases ? phases.map((p, i) => (
              <div key={p.name} className="recon">
                <span className={`dot c${(p.group ?? i) % 5}`} /> <b>{p.name}</b> <span className="muted">({p.moves} moves, {formatTime(dur[i])})</span>
                <div className="mono">{notation(parts[i]) || "(already done)"}</div>
                {recs?.[i] && <Recs rec={recs[i]!} />}
              </div>
            )) : <div className="mono">{notation(solve.moves)}</div>}
            {recs === undefined && def?.f2lMoves && <p className="muted">Finding shorter F2L solutions…</p>}
          </div>
          <Replay solve={solve} />
        </div>
      )}
    </Section>
  );
}
