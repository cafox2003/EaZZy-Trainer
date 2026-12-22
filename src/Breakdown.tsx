import { compressMoves } from "./moves";
import { Replay } from "./Replay";
import { durations } from "./segment";
import { formatTime } from "./stats";
import type { Solve } from "./types";

const tps = (moves: number, ms: number) => (ms ? (moves / (ms / 1000)).toFixed(2) : "-");

export function Breakdown({ solve, history, onDelete }: { solve: Solve; history: Solve[]; onDelete: () => void }) {
  const phases = solve.phases;
  const dur = phases ? durations(phases) : [];
  const same = history.filter((h) => h.phases?.length === phases?.length);
  const avg = (i: number) => same.reduce((a, h) => a + durations(h.phases!)[i], 0) / same.length;
  const avgTotal = history.reduce((a, h) => a + h.time, 0) / history.length;
  let from = 0;

  return (
    <section className="card">
      <div className="row" style={{ justifyContent: "space-between" }}>
        <h2>Solve from {new Date(solve.at).toLocaleString()}</h2>
        <button onClick={() => window.confirm("Delete this solve?") && onDelete()}>Delete</button>
      </div>
      <p className="mono">Scramble: {solve.scramble}{solve.orientation && ` · held ${solve.orientation}`}</p>
      <div className="two">
        <div>
          {phases ? (
            <>
              <div className="bar">
                {phases.map((p, i) => (
                  <div key={p.name} className={`seg c${i % 5}`} style={{ flexGrow: Math.max(dur[i], 1) }} title={p.name}>{p.name}</div>
                ))}
              </div>
              <table>
                <thead><tr><th>Phase</th><th>Time</th><th>%</th><th>Moves</th><th>TPS</th><th>Pause</th><th>Avg time</th></tr></thead>
                <tbody>
                  {phases.map((p, i) => {
                    const part = compressMoves(solve.moves.slice(from, (from += p.moves)).map((m) => m.move)).join(" ");
                    return [
                      <tr key={p.name}>
                        <td><span className={`dot c${i % 5}`} /> {p.name}</td>
                        <td>{formatTime(dur[i])}</td><td>{Math.round((dur[i] / solve.time) * 100)}%</td>
                        <td>{p.moves}</td><td>{tps(p.moves, dur[i])}</td><td>{formatTime(p.pause)}</td><td>{formatTime(avg(i))}</td>
                      </tr>,
                      <tr key={`${p.name}-moves`} className="sol"><td colSpan={7}>{part || "(already done)"}</td></tr>,
                    ];
                  })}
                  <tr className="total">
                    <td>Total</td><td>{formatTime(solve.time)}</td><td>100%</td>
                    <td>{solve.moves.length}</td><td>{tps(solve.moves.length, solve.time)}</td><td /><td>{formatTime(avgTotal)}</td>
                  </tr>
                </tbody>
              </table>
            </>
          ) : (
            <>
              <p className="status">Could not split this solve into phases (the cube may not have started solved).</p>
              <p>Total {formatTime(solve.time)} · {solve.moves.length} moves · {tps(solve.moves.length, solve.time)} TPS</p>
              <p className="mono">{compressMoves(solve.moves.map((m) => m.move)).join(" ")}</p>
            </>
          )}
        </div>
        <Replay solve={solve} />
      </div>
    </section>
  );
}
