import { useEffect, useRef, useState } from "react";
import { loadMethods } from "./data";
import { rotationString } from "./orientation";
import { parseScramble } from "./scramble";
import { segment, stepsFor } from "./segment";
import { Breakdown } from "./Breakdown";
import { Section } from "./Section";
import { AlgReference } from "./AlgReference";
import { useSession, type Tap } from "./session";
import { Timer } from "./Timer";
import { Trainer } from "./Trainer";
import { useTrainer } from "./trainerStore";
import { analyse } from "./analysis";
import { addItems, suggestItems } from "./trainer";
import { ao, formatTime } from "./stats";
import { Viz, type VizApi } from "./Viz";
import type { Storage } from "./storage";
import type { MethodDef, Solve } from "./types";

// single x turns first (most common), then single y turns, then every other combination
const ORIENTATIONS = [
  "", "x", "x'", "x2", "y", "y'", "y2",
  ...["x", "x'", "x2"].flatMap((x) => ["y", "y'", "y2"].map((y) => rotationString(x, y))),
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
  const [selected, setSelected] = useState<number | null>(null); // `at` of the solve being inspected; null = latest
  const viz = useRef<VizApi | null>(null);
  const tap: Tap = useRef(null);
  const [trainer, updateTrainer] = useTrainer(storage);

  useEffect(() => {
    loadMethods().then(setMethods);
    storage.loadSolves().then(setSolves);
  }, [storage]);

  const def = methods[method];
  const llKey = def && ll in def.lastLayer.options ? ll : (def?.lastLayer.default ?? "");

  // the session callback is registered once, so read current settings through a ref
  const steps = def ? stepsFor(def, llKey) : [];
  const settings = useRef({ method, lastLayer: llKey, orientation, steps, def });
  settings.current = { method, lastLayer: llKey, orientation, steps, def };

  const s = useSession(orientation, viz, (r) => {
    const { steps, def, ...rest } = settings.current;
    const solve: Solve = { at: Date.now(), ...rest, ...r };
    segment(solve, steps).catch(() => null).then((phases) => {
      const done = phases ? { ...solve, phases } : solve;
      storage.saveSolve(done);
      setSolves((all) => [...all, done]);
      setSelected(null);
      // blunders and inaccuracies go straight into the trainer
      if (def && phases) analyse(done, def).then((a) => updateTrainer((t) => addItems(t, suggestItems(done, steps, a, t.settings))));
    });
  }, tap);

  const pick = (key: string, set: (v: string) => void) => (e: { target: { value: string } }) => {
    storage.setSetting(key, e.target.value);
    set(e.target.value);
  };

  const times = solves.map((x) => x.time);
  const shown = solves.find((x) => x.at === selected) ?? solves[solves.length - 1];
  const remove = (at: number) => {
    storage.deleteSolve(at);
    setSolves((all) => all.filter((x) => x.at !== at));
    setSelected(null);
  };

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

      <Section id="settings" title="Settings" storage={storage}>
        <div className="row">
          <label>Method
            <select value={method} onChange={pick("method", setMethod)}>
              {Object.entries(methods).map(([id, m]) => <option key={id} value={id}>{m.name}</option>)}
            </select>
          </label>
          <label>Last layer
            <select value={llKey} onChange={pick("ll", setLL)}>
              {def && Object.entries(def.lastLayer.options).map(([id, st]) => <option key={id} value={id}>{st.map((x) => x.name).join(" / ")}</option>)}
            </select>
          </label>
          <label>Solving orientation
            <select value={orientation} onChange={pick("orientation", setOrientation)}>
              {ORIENTATIONS.map((o) => <option key={o} value={o}>{o || "standard"}</option>)}
            </select>
          </label>
        </div>
      </Section>

      {shown && (
        <Breakdown
          solve={shown}
          def={methods[shown.method]}
          history={solves.filter((x) => x.method === shown.method && x.lastLayer === shown.lastLayer)}
          storage={storage}
        />
      )}

      <Section id="session" title="Session · click a time to analyse it" storage={storage}>
        <div className="stats">
          <div><b>{formatTime(times.length ? Math.min(...times) : null)}</b><span>best</span></div>
          <div><b>{formatTime(ao(times, 5))}</b><span>ao5</span></div>
          <div><b>{formatTime(ao(times, 12))}</b><span>ao12</span></div>
          <div><b>{solves.length}</b><span>solves</span></div>
        </div>
        <div className="scroll">
          <table>
            <thead><tr><th /><th>Time</th><th>Moves</th><th>TPS</th><th>Method</th><th>Orientation</th></tr></thead>
            <tbody>
              {[...solves].reverse().map((x) => (
                <tr key={x.at} className={x.at === shown?.at ? "picked" : "pick"} onClick={() => setSelected(x.at)}>
                  <td>
                    <button className="x" title="Delete this solve" onClick={(e) => { e.stopPropagation(); window.confirm(`Delete ${formatTime(x.time)}?`) && remove(x.at); }}>✕</button>
                  </td>
                  <td>{formatTime(x.time)}</td><td>{x.moves.length}</td><td>{(x.moves.length / (x.time / 1000)).toFixed(2)}</td>
                  <td>{methods[x.method]?.name ?? x.method}</td><td>{x.orientation || "standard"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Trainer storage={storage} state={trainer} update={updateTrainer} rotation={orientation} tap={tap} connected={!!s.cube} />

      <AlgReference storage={storage} trainer={{ state: trainer, update: updateTrainer }} />
    </main>
  );
}
