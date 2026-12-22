import { useEffect, useRef, useState } from "react";
import { loadMethods } from "./data";
import { rotationString } from "./orientation";
import { parseScramble } from "./scramble";
import { useSession } from "./session";
import { ao, formatTime } from "./stats";
import { Viz, type VizApi } from "./Viz";
import type { Storage } from "./storage";
import type { MethodDef, Solve } from "./types";

// single x turns first (most common), then single y turns, then every other combination
const ORIENTATIONS = [
  "", "x2", "x", "x'", "y", "y'", "y2",
  ...["x2", "x", "x'"].flatMap((x) => ["y", "y'", "y2"].map((y) => rotationString(x, y))),
];

function Scramble({ text, phase, idx, undo }: { text: string; phase: string; idx: number; undo: string[] }) {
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

function Timer({ phase, startedAt, lastTime }: { phase: string; startedAt: number; lastTime: number | null }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (phase !== "solving") return;
    let id = requestAnimationFrame(function tick() { setNow(performance.now()); id = requestAnimationFrame(tick); });
    return () => cancelAnimationFrame(id);
  }, [phase]);
  const ms = phase === "solving" ? Math.max(0, now - startedAt) : phase === "ready" ? 0 : lastTime;
  return <div className={`timer ${phase}`}>{formatTime(ms)}</div>;
}

const STATUS = {
  scrambling: "Apply the scramble on your cube",
  ready: "Scrambled. Timer starts on your first move",
  solving: "Solving…",
};

export function App({ storage }: { storage: Storage }) {
  const [methods, setMethods] = useState<Record<string, MethodDef>>({});
  const [method, setMethod] = useState(storage.getSetting("method") ?? "cfop");
  const [ll, setLL] = useState(storage.getSetting("ll") ?? "");
  const [orientation, setOrientation] = useState(storage.getSetting("orientation") ?? "");
  const [solves, setSolves] = useState<Solve[]>([]);
  const viz = useRef<VizApi | null>(null);

  useEffect(() => {
    loadMethods().then(setMethods);
    storage.loadSolves().then(setSolves);
  }, [storage]);

  const def = methods[method];
  const llKey = def && ll in def.lastLayer.options ? ll : (def?.lastLayer.default ?? "");

  // the session callback is registered once, so read current settings through a ref
  const settings = useRef({ method, lastLayer: llKey, orientation });
  settings.current = { method, lastLayer: llKey, orientation };

  const s = useSession(orientation, viz, (r) => {
    const solve: Solve = { at: Date.now(), ...settings.current, ...r };
    storage.saveSolve(solve);
    setSolves((all) => [...all, solve]);
  });

  const pick = (key: string, set: (v: string) => void) => (e: { target: { value: string } }) => {
    storage.setSetting(key, e.target.value);
    set(e.target.value);
  };

  const times = solves.map((x) => x.time);
  const recent = solves.slice(-10).reverse();

  return (
    <main>
      <header>
        <h1>Cube Trainer</h1>
        <div className="row">
          {s.cube ? (
            <>
              <span>● {s.cube.name()}</span>
              <button onClick={s.disconnect}>Disconnect</button>
            </>
          ) : (
            <button className="primary" onClick={s.connect}>Connect cube</button>
          )}
        </div>
      </header>
      {s.error && <p className="error">{s.error}</p>}

      <section className="top">
        <div className="card">
          <Timer phase={s.phase} startedAt={s.startedAt} lastTime={s.lastTime} />
          <div className="status">{s.cube ? STATUS[s.phase] : "Connect your cube to start"}</div>
          {s.scramble ? <Scramble text={s.scramble} phase={s.phase} idx={s.track.idx} undo={s.track.undo} /> : <div className="scramble">Generating scramble…</div>}
          <div className="row" style={{ justifyContent: "center" }}>
            <button onClick={s.newScramble}>Skip scramble</button>
            <button onClick={s.reset} title="Tell the app your cube is solved right now (e.g. if it was mixed up when you connected)">Reset cube state</button>
          </div>
        </div>
        <div className="card"><Viz api={viz} /></div>
      </section>

      <section className="card">
        <h2>Settings</h2>
        <div className="row">
          <label>Method
            <select value={method} onChange={pick("method", setMethod)}>
              {Object.entries(methods).map(([id, m]) => <option key={id} value={id}>{m.name}</option>)}
            </select>
          </label>
          <label>Last layer
            <select value={llKey} onChange={pick("ll", setLL)}>
              {def && Object.entries(def.lastLayer.options).map(([id, steps]) => <option key={id} value={id}>{steps.join(" / ")}</option>)}
            </select>
          </label>
          <label>Solving orientation
            <select value={orientation} onChange={pick("orientation", setOrientation)}>
              {ORIENTATIONS.map((o) => <option key={o} value={o}>{o || "standard"}</option>)}
            </select>
          </label>
        </div>
      </section>

      <section className="card">
        <h2>Session</h2>
        <div className="stats">
          <div><b>{formatTime(times.length ? Math.min(...times) : null)}</b><span>best</span></div>
          <div><b>{formatTime(ao(times, 5))}</b><span>ao5</span></div>
          <div><b>{formatTime(ao(times, 12))}</b><span>ao12</span></div>
          <div><b>{solves.length}</b><span>solves</span></div>
        </div>
        <table>
          <thead><tr><th>Time</th><th>Moves</th><th>TPS</th><th>Method</th><th>Orientation</th></tr></thead>
          <tbody>
            {recent.map((x) => (
              <tr key={x.at}>
                <td>{formatTime(x.time)}</td><td>{x.moves.length}</td><td>{(x.moves.length / (x.time / 1000)).toFixed(2)}</td>
                <td>{methods[x.method]?.name ?? x.method}</td><td>{x.orientation || "standard"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
