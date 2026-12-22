import { useState } from "react";
import { compressMoves } from "./moves";
import { Replay } from "./Replay";
import { Section } from "./Section";
import { durations } from "./segment";
import { formatTime } from "./stats";
import type { Storage } from "./storage";
import type { Solve } from "./types";

const tps = (moves: number, ms: number) => (ms ? (moves / (ms / 1000)).toFixed(2) : "-");
const notation = (moves: Solve["moves"]) => compressMoves(moves.map((m) => m.move)).join(" ");

export function Breakdown({ solve, history, storage }: { solve: Solve; history: Solve[]; storage: Storage }) {
  const [tab, setTab] = useState<"overview" | "recon">("overview");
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
        <button className={tab === "overview" ? "on" : ""} onClick={() => setTab("overview")}>Overview</button>
        <button className={tab === "recon" ? "on" : ""} onClick={() => setTab("recon")}>Reconstruction</button>
      </div>

      {!phases && <p className="status">Could not split this solve into phases (the cube may not have started solved).</p>}

      {tab === "overview" && (
        <>
          {phases && (
            <div className="bar">
              {phases.map((p, i) => <div key={p.name} className={`seg c${i % 5}`} style={{ flexGrow: Math.max(dur[i], 1) }} title={p.name}>{p.name}</div>)}
            </div>
          )}
          <table>
            <thead><tr><th>Phase</th><th>Time</th><th>%</th><th>Moves</th><th>TPS</th><th>Pause</th><th>Avg time</th></tr></thead>
            <tbody>
              {(phases ?? []).map((p, i) => (
                <tr key={p.name}>
                  <td><span className={`dot c${i % 5}`} /> {p.name}</td>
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
                <span className={`dot c${i % 5}`} /> <b>{p.name}</b> <span className="muted">({p.moves} moves, {formatTime(dur[i])})</span>
                <div className="mono">{notation(parts[i]) || "(already done)"}</div>
              </div>
            )) : <div className="mono">{notation(solve.moves)}</div>}
          </div>
          <Replay solve={solve} />
        </div>
      )}
    </Section>
  );
}
