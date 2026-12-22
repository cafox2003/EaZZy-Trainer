import { useEffect, useRef, useState } from "react";
import type { KPattern } from "cubing/kpuzzle";
import { cube3x3x3 } from "cubing/puzzles";
import { Alg } from "cubing/alg";
import { CaseDiagram } from "./AlgReference";
import { Scramble } from "./Scramble";
import { Tracker, parseScramble } from "./scramble";
import { LABEL } from "./grades";
import { coalesceMoves } from "./moves";
import { remapMove } from "./orientation";
import { grade, type Grade } from "./recommend";
import { holds } from "./segment";
import { Section } from "./Section";
import type { Tap } from "./session";
import { formatTime } from "./stats";
import type { Storage } from "./storage";
import { Timer } from "./Timer";
import {
  buildDrill, isLearned, itemName, pickNext, recordAttempt, removeItem, restoreDismissed,
  type Drill, type Item, type TrainRequest, type TrainerHandle, type TrainerSettings,
} from "./trainer";
import { Viz, type VizApi } from "./Viz";

const ADVANCE_MS = 1800;
const DEMO_STEP_MS = 450;

interface Result { time: number; htm: number; grade: Grade; peeked: boolean }
type Stage = "ready" | "running" | "done" | "demo";

// Working fields for the rep in progress; the cube's move handler is registered once, so it reads these through a ref.
interface Run { tracker: Tracker | null; drill: Drill | null; item: Item | null; stage: Stage; pattern: KPattern | null; moves: string[]; t0: number; peeked: boolean }

export function Trainer({ state, update, rotation, tap, connected, request }: TrainerHandle & { rotation: string; tap: Tap; connected: boolean; request: TrainRequest | null }) {
  const { items, settings } = state;
  const viz = useRef<VizApi | null>(null);
  const run = useRef<Run>({ tracker: null, drill: null, item: null, stage: "ready", pattern: null, moves: [], t0: 0, peeked: false });
  const solved = useRef<KPattern | null>(null);
  const timers = useRef<number[]>([]);
  const [drill, setDrill] = useState<Drill | null>(null);
  const [itemId, setItemId] = useState<string | null>(null);
  const [rep, setRep] = useState(1);
  const [stage, setStageState] = useState<Stage>("ready");
  const [startedAt, setStartedAt] = useState(0);
  const [result, setResult] = useState<Result | null>(null);
  const [track, setTrack] = useState({ idx: 0, undo: [] as string[] });
  const [paused, setPaused] = useState(false);

  const stateRef = useRef(state);
  stateRef.current = state;
  const showAlg = settings.showAlg;
  const item = items.find((i) => i.id === itemId) ?? null;

  const setStage = (s: Stage) => { run.current.stage = s; setStageState(s); };
  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };

  const start = async (it: Item, nextRep: number) => {
    clearTimers();
    solved.current ??= (await cube3x3x3.kpuzzle()).defaultPattern();
    const d = buildDrill(solved.current, it, rotation, settings.randomAuf);
    Object.assign(run.current, { drill: d, item: it, pattern: d.start, moves: [], peeked: settings.showAlg, tracker: new Tracker(parseScramble(d.solution).steps) });
    setTrack({ idx: 0, undo: [] });
    setStage("ready");
    setDrill(d); setItemId(it.id); setRep(nextRep); setResult(null);
  };
  const stop = () => { clearTimers(); tap.current = null; run.current.drill = null; setDrill(null); setItemId(null); setPaused(false); };
  const next = (current?: string) => { const n = pickNext(stateRef.current, current); n ? start(n, 1) : stop(); };

  // a "Train" button elsewhere asked for a case; by now it is in the list
  useEffect(() => {
    if (!request) return;
    const it = stateRef.current.items.find((i) => i.id === request.item.id) ?? request.item;
    start(it, 1);
  }, [request]); // eslint-disable-line react-hooks/exhaustive-deps

  // show the case on the virtual cube: the physical cube never needs to be set up
  useEffect(() => { if (drill) viz.current?.setup(drill.view); }, [drill]);

  const finish = (time: number) => {
    const r = run.current;
    const htm = coalesceMoves(r.moves).length;
    const g = grade(htm, r.drill!.expected);
    const res = { time, htm, grade: g, peeked: r.peeked };
    setResult(res);
    setStage("done");
    update((t) => recordAttempt(t, r.item!.id, { at: Date.now(), ...res }));
  };

  // while a case is up, cube moves go to the drill instead of the solving session
  const active = drill !== null;
  useEffect(() => {
    if (!active) return;
    tap.current = (raw, ts) => {
      const r = run.current;
      if (!r.drill || !r.pattern) return false;
      if (r.stage === "done" || r.stage === "demo") return true;
      const move = remapMove(raw, rotation);
      if (r.stage === "ready") { r.t0 = ts; r.moves = []; setStartedAt(performance.now()); setStage("running"); }
      r.pattern = r.pattern.applyMove(move);
      r.moves.push(move);
      viz.current?.move(move);
      r.tracker!.move(move);
      setTrack({ idx: r.tracker!.idx, undo: r.tracker!.undo() });
      if (holds(r.drill.ref, r.pattern, r.drill.goal)) finish(ts - r.t0);
      return true;
    };
    return () => { tap.current = null; };
  }, [active, rotation]); // eslint-disable-line react-hooks/exhaustive-deps

  // after a rep: the next one of this case, or the next case once `reps` are done
  useEffect(() => {
    if (stage !== "done" || paused || !itemId) return;
    const id = window.setTimeout(() => (rep < settings.reps ? start(run.current.item!, rep + 1) : next(itemId)), ADVANCE_MS);
    return () => clearTimeout(id);
  }, [stage, paused]); // eslint-disable-line react-hooks/exhaustive-deps

  // play the solution on the virtual cube, then put the case back so it can still be drilled
  const demo = () => {
    const r = run.current;
    if (!r.drill) return;
    clearTimers();
    r.peeked = true;
    setStage("demo");
    viz.current?.setup(r.drill.view);
    const moves = Array.from(new Alg(r.drill.solution).experimentalLeafMoves(), (m) => m.toString());
    moves.forEach((m, i) => timers.current.push(window.setTimeout(() => viz.current?.move(m), (i + 1) * DEMO_STEP_MS)));
    timers.current.push(window.setTimeout(() => {
      viz.current?.setup(r.drill!.view);
      r.pattern = r.drill!.start; r.moves = [];
      r.tracker = new Tracker(parseScramble(r.drill!.solution).steps); setTrack({ idx: 0, undo: [] });
      setStage("ready");
    }, (moves.length + 2) * DEMO_STEP_MS));
  };
  const retry = () => { clearTimers(); const r = run.current; r.pattern = r.drill!.start; r.moves = []; r.tracker = new Tracker(parseScramble(r.drill!.solution).steps); setTrack({ idx: 0, undo: [] }); r.peeked = settings.showAlg; viz.current?.setup(r.drill!.view); setResult(null); setStage("ready"); };
  const set = (patch: Partial<TrainerSettings>) => update((t) => ({ ...t, settings: { ...t.settings, ...patch } }));
  const remove = (id: string) => { if (id === itemId) stop(); update((t) => removeItem(t, id)); };

  const last = (i: Item) => i.attempts[i.attempts.length - 1];
  const learned = items.filter(isLearned).length;

  return (
    <Section title={`Trainer · ${items.length} cases${items.length ? `, ${learned} learned` : ""}`}>
      <div className="row" style={{ marginBottom: ".75rem" }}>
        <label>Add automatically
          <select value={settings.autoAdd} onChange={(e) => set({ autoAdd: e.target.value as TrainerSettings["autoAdd"] })}>
            <option value="inaccurate">inaccuracies and blunders</option><option value="blunder">blunders only</option><option value="off">never</option>
          </select>
        </label>
        <label><input type="checkbox" checked={settings.f2l} onChange={(e) => set({ f2l: e.target.checked })} /> F2L pairs</label>
        <label><input type="checkbox" checked={settings.algs} onChange={(e) => set({ algs: e.target.checked })} /> Algs</label>
        <label>Reps per case
          <input type="number" min={1} max={20} value={settings.reps} onChange={(e) => set({ reps: Math.max(1, Number(e.target.value) || 1) })} style={{ width: "4rem" }} />
        </label>
        <label><input type="checkbox" checked={settings.randomAuf} onChange={(e) => set({ randomAuf: e.target.checked })} /> Random U turn before algs</label>
        <label>Order
          <select value={settings.order} onChange={(e) => set({ order: e.target.value as TrainerSettings["order"] })}>
            <option value="weakest">weakest first</option><option value="random">random</option><option value="added">as added</option>
          </select>
        </label>
      </div>

      {drill && item && (
        <div className="drill">
          <div className="card"><Viz api={viz} /></div>
          <div>
            <h3 style={{ margin: 0 }}>{itemName(item)}{item.kind === "alg" && <span className="muted"> · {item.set.toUpperCase()}</span>} <span className="muted">· rep {rep}/{settings.reps}</span></h3>
            <Timer phase={stage === "running" ? "solving" : stage === "done" ? "done" : "ready"} startedAt={startedAt} lastTime={result?.time ?? null} />
            {!connected && stage !== "demo" && <p className="muted">Connect your cube to drill; the case is already set up on the virtual cube, so the physical one can stay as it is.</p>}
            {stage === "ready" && connected && <p className="status">Do the solution on your cube. The timer starts on your first move.</p>}
            {stage === "demo" && <p className="status">Watch the solution…</p>}
            {result && (
              <p className="status">
                <button className={`badge ${result.grade}`}>{LABEL[result.grade]}</button> {formatTime(result.time)} · {result.htm} moves (suggested {drill.expected})
                {result.peeked && <span className="muted"> · alg was visible, so it won't count as learned</span>}
              </p>
            )}
            {showAlg && (
              <div className="mono" style={{ fontSize: "1.2rem" }}>
                <Scramble text={drill.solution} phase="scrambling" idx={stage === "done" ? Infinity : track.idx} undo={track.undo} />
                {item.kind === "alg" && item.algs.length > 1 && <div className="muted">Other algs: {item.algs.filter((a) => a !== drill.solution).join(" · ")}</div>}
              </div>
            )}
            {item.kind === "alg" && showAlg && <CaseDiagram alg={item.algs[0]} edges={item.solves === "all" ? "full" : item.solves === "orientation" ? "top" : "oriented"} />}
            <div className="row" style={{ marginTop: ".5rem" }}>
              <button onClick={demo} disabled={stage === "demo"}>Show me</button>
              <button onClick={() => { const v = !showAlg; set({ showAlg: v }); if (v) run.current.peeked = true; }}>{showAlg ? "Hide alg" : "Show alg"}</button>
              <button onClick={retry}>Repeat</button>
              <button onClick={() => (rep < settings.reps ? start(item, rep + 1) : next(item.id))}>Skip</button>
              <button onClick={() => next(item.id)}>Next case</button>
              {stage === "done" && <button onClick={() => setPaused((p) => !p)}>{paused ? "Resume auto-advance" : "Pause"}</button>}
              <button onClick={stop}>Stop</button>
            </div>
            {connected && <p className="muted">The physical cube is ignored by the session while you drill; press Reset cube state when it is solved again.</p>}
          </div>
        </div>
      )}

      {!drill && items.length > 0 && <button className="primary" onClick={() => next()}>Start training</button>}
      {items.length === 0 && <p className="muted">Nothing here yet. Cases you blunder (or get wrong a little, per the setting above) in a solve are added automatically, or press “+ Train” in the algorithm reference.</p>}

      {items.length > 0 && (
        <div className="scroll">
          <table>
            <thead><tr><th /><th>Case</th><th>Type</th><th>Alg</th><th>Tries</th><th>Last</th><th>Status</th><th /></tr></thead>
            <tbody>
              {items.map((i) => {
                const l = last(i);
                return (
                  <tr key={i.id} className={i.id === itemId ? "picked" : undefined}>
                    <td><button className="x" title="Remove it from the trainer for good" onClick={() => remove(i.id)}>✕</button></td>
                    <td>{itemName(i)}</td>
                    <td>{i.kind === "alg" ? "alg" : "F2L"}{i.source === "auto" ? "" : " · manual"}</td>
                    <td className="mono">{i.kind === "alg" ? i.algs[0] : i.solution}</td>
                    <td>{i.attempts.length}</td>
                    <td>{l ? <><span className={`badge ${l.grade}`}>{LABEL[l.grade]}</span> {formatTime(l.time)}</> : "-"}</td>
                    <td>{isLearned(i) ? <span className="good">learned</span> : l ? "practising" : "new"}</td>
                    <td><button onClick={() => start(i, 1)}>Train</button></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {state.dismissed.length > 0 && (
        <p className="muted">{state.dismissed.length} removed and kept out. <button onClick={() => update(restoreDismissed)}>Let them come back</button></p>
      )}
    </Section>
  );
}
