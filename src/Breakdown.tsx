import { useEffect, useState, type ReactNode } from "react";
import { coalesceMoves, compressMoves } from "./moves";
import type { CaseInfo } from "./cases";
import type { CrossRec } from "./eocross";
import { analyse, type Analysis } from "./analysis";
import { LABEL, withSkip } from "./grades";
import { caseOfStep, shortId, type Item } from "./trainer";
import { stepsFor } from "./segment";
import { grade, type Grade, type PairRec } from "./recommend";
import { Replay } from "./Replay";
import { Section } from "./Section";
import { durations } from "./segment";
import { formatTime } from "./stats";
import type { Storage } from "./storage";
import type { MethodDef, Solve } from "./types";

const tps = (moves: number, ms: number) => (ms ? (moves / (ms / 1000)).toFixed(2) : "-");
const notation = (moves: Solve["moves"]) => compressMoves(moves.map((m) => m.move)).join(" ");


function CaseInsight({ kase, moves, htm, action }: { kase: CaseInfo; moves: string; htm: number; action?: ReactNode }) {
  const diff = htm - kase.best.htm;
  const others = kase.algs.filter((a) => !kase.best.alg.includes(a));
  return (
    <div className="insight">
      <div className="head"><span><b>{kase.name}</b> · yours, {htm} moves: <span className="mono">{moves}</span></span>{action}</div>
      <div><b>Suggested</b> · {kase.best.htm} moves: <span className="mono">{kase.best.alg}</span></div>
      <div className="muted">{diff < 0 ? `${-diff} moves shorter than suggested.` : diff === 0 ? "Matches the shortest reference alg." : `${diff} moves longer than suggested.`}</div>
      {others.length > 0 && <div className="muted">Other algs: {others.map((a) => <span key={a} className="mono"> {a} ·</span>)}</div>}
    </div>
  );
}

function CrossInsight({ rec, name, moves }: { rec: CrossRec; name: string; moves: string }) {
  const diff = rec.best ? rec.htm - rec.best.htm : 0;
  return (
    <div className="insight">
      <div><b>Your {name}</b> · {rec.htm} moves: <span className="mono">{moves}</span></div>
      {rec.best ? <div><b>Shortest</b> · {rec.best.htm} moves: <span className="mono">{rec.best.alg}</span></div> : <div className="muted">No short solution found.</div>}
      {rec.best && <div className="muted">{diff === 0 ? "As short as possible." : `${diff} moves longer than the shortest.`}</div>}
    </div>
  );
}

function Insight({ rec, moves, action }: { rec: PairRec; moves: string; action?: ReactNode }) {
  const diff = rec.best ? rec.htm - rec.best.htm : 0;
  return (
    <div className="insight">
      <div className="head"><span><b>Your {rec.pair} pair</b>{rec.case && <span className="muted"> #{shortId(rec.case.key)}</span>} · {rec.htm} moves: <span className="mono">{moves}</span></span>{action}</div>
      {rec.best ? (
        <div><b>Suggested</b> · {rec.best.htm} moves: <span className="mono">{rec.best.alg}</span></div>
      ) : (
        <div className="muted">No short suggestion found for this pair.</div>
      )}
      {rec.best && (
        <div className="muted">
          {diff < 0 ? `${-diff} moves shorter than suggested.` : diff === 0 ? "Matches the shortest solution." : `${diff} moves longer than suggested.`}
        </div>
      )}
    </div>
  );
}

export function Breakdown({ solve, def, history, onTrain }: { solve: Solve; def?: MethodDef; history: Solve[]; onTrain: (item: Item) => void }) {
  const [tab, setTab] = useState<"overview" | "recon">("recon");
  const [step, setStep] = useState<number | null>(null); // phase shown on the cube, null = whole solve
  const [open, setOpen] = useState<number | null>(null); // phase whose insight is expanded
  const [recs, setRecs] = useState<(PairRec | null)[] | null | undefined>(undefined); // undefined = still working
  const [cases, setCases] = useState<(CaseInfo | null)[] | null>(null);
  const [cross, setCross] = useState<(CrossRec | null)[] | null>(null);
  const [all, setAll] = useState<Analysis | null>(null);
  useEffect(() => {
    if (tab !== "recon" || !def) { setCases(null); setRecs(null); setCross(null); setAll(null); return; }
    let live = true;
    setRecs(def.f2lMoves && solve.phases ? undefined : null);
    analyse(solve, def).then((a) => { if (live) { setCases(a.cases); setCross(a.cross); setAll(a); setRecs(def.f2lMoves && solve.phases ? a.recs : null); } });
    return () => { live = false; };
  }, [tab, solve, def]);
  useEffect(() => setStep(null), [solve.at]);
  const phases = solve.phases;
  const dur = phases ? durations(phases) : [];
  const same = history.filter((h) => h.phases?.length === phases?.length);
  // skipped phases (no moves) say nothing about how long the phase takes, so they are left out of the average
  const avg = (i: number) => {
    const times = same.filter((h) => h.phases![i].moves > 0).map((h) => durations(h.phases!)[i]);
    return times.length ? times.reduce((a, b) => a + b, 0) / times.length : null;
  };
  const avgTotal = history.reduce((a, h) => a + h.time, 0) / history.length;
  let from = 0;
  const starts: number[] = [];
  const parts = (phases ?? []).map((p) => { starts.push(from); return solve.moves.slice(from, (from += p.moves)); });

  return (
    <Section title={`Solve analysis · ${formatTime(solve.time)} · ${new Date(solve.at).toLocaleString()}`}>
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
                  {p.moves ? (
                    <>
                      <td>{formatTime(dur[i])}</td><td>{Math.round((dur[i] / solve.time) * 100)}%</td>
                      <td>{p.moves}</td><td>{tps(p.moves, dur[i])}</td><td>{formatTime(p.pause)}</td>
                    </>
                  ) : (
                    <><td className="muted">skip</td><td>-</td><td>0</td><td>-</td><td>-</td></>
                  )}
                  <td>{formatTime(avg(i))}</td>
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
            <p className="mono">Scramble: {solve.scramble}</p>
            {solve.orientation && (
              <div className="phase"><div className="pname"><span className="dot c5" /> <b>Inspection</b>: <span className="mono">{solve.orientation}</span></div></div>
            )}
            {phases ? phases.map((p, i) => {
              const rec = recs?.[i];
              const kase = cases?.[i];
              const cr = cross?.[i];
              const trainable = all && def ? caseOfStep(solve, stepsFor(def, solve.lastLayer), all, i) : null;
              const trainBtn = trainable && <button className="train" title="Practise this case in the trainer" onClick={() => onTrain(trainable)}>Train</button>;
              const userHtm = coalesceMoves(parts[i].map((m) => m.move)).length; // graded without redundant turns
              const text = notation(parts[i]);
              return (
                <div key={p.name} className={`phase pick${step === i ? " picked" : ""}`} onClick={() => setStep(step === i ? null : i)} title="Show this step on the cube" tabIndex={0} onKeyDown={(e) => e.target === e.currentTarget && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setStep(step === i ? null : i))}>
                  <div className="pname">
                    <span className={`dot c${(p.group ?? i) % 5}`} /> <b>{p.name}</b>{(p.pair ?? kase?.name) && ` · ${p.pair ?? kase?.name}`}
                    {p.moves > 0 && <span className="muted"> {p.moves} · {formatTime(dur[i])}</span>}
                  </div>
                  <div className="mono pmoves">{text || <span className="muted">skip</span>}</div>
                  <div>
                    {rec?.grade && (() => {
                      const g = withSkip(rec.grade, phases, i);
                      return <button className={`badge ${g}`} aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)} title={g !== rec.grade ? "Brilliant: this also took care of the next step" : undefined}>{LABEL[g]}</button>;
                    })()}
                    {cr?.grade && (() => {
                      const g = withSkip(cr.grade, phases, i);
                      return <button className={`badge ${g}`} aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>{LABEL[g]}</button>;
                    })()}
                    {cr && !cr.grade && <button className="badge" onClick={() => setOpen(open === i ? null : i)}>No suggestion</button>}
                    {rec && !rec.grade && <button className="badge" onClick={() => setOpen(open === i ? null : i)}>No suggestion</button>}
                    {kase && (() => {
                      const g: Grade = withSkip(grade(userHtm, kase.best.htm), phases, i);
                      return <button className={`badge ${g}`} aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>{LABEL[g]}</button>;
                    })()}
                  </div>
                  {cr && open === i && <CrossInsight rec={cr} name={p.name} moves={text} />}
                  {rec && open === i && <Insight rec={rec} moves={text} action={trainBtn} />}
                  {kase && open === i && <CaseInsight kase={kase} moves={text} htm={userHtm} action={trainBtn} />}
                </div>
              );
            }) : <div className="mono">{notation(solve.moves)}</div>}
            {recs === undefined && def?.f2lMoves && <p className="muted">Finding shorter F2L solutions…</p>}
          </div>
          <div>
            <Replay solve={solve} range={step === null || !phases ? undefined : [starts[step], starts[step] + phases[step].moves]} />
            {step !== null && <p className="muted">Showing {phases![step].name}. <button onClick={() => setStep(null)}>Whole solve</button></p>}
          </div>
        </div>
      )}
    </Section>
  );
}
