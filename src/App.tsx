import { useEffect, useRef, useState } from "react";
import { loadMethods } from "./data";
import { rotationString } from "./orientation";
import { parseScramble } from "./scramble";
import { segment, stepsFor } from "./segment";
import { Breakdown } from "./Breakdown";
import { AlgReference } from "./AlgReference";
import { useSession, type Tap } from "./session";
import { Timer } from "./Timer";
import { Scramble } from "./Scramble";
import { Trainer } from "./Trainer";
import { useTrainer } from "./trainerStore";
import { analyse } from "./analysis";
import { detectLastLayer } from "./detect";
import { addItems, minePhases, recordMine, suggestItems, type Item, type TrainRequest } from "./trainer";
import { ao, formatTime } from "./stats";
import { Viz, type VizApi } from "./Viz";
import type { Storage } from "./storage";
import type { MethodDef, Solve } from "./types";

// single x turns first (most common), then single y turns, then every other combination
const ORIENTATIONS = [
  "", "x", "x'", "x2", "y", "y'", "y2",
  ...["x", "x'", "x2"].flatMap((x) => ["y", "y'", "y2"].map((y) => rotationString(x, y))),
];

type Tab = "solve" | "trainer" | "algs";
const TABS: [Tab, string][] = [["solve", "Solve"], ["trainer", "Trainer"], ["algs", "Algorithms"]];

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" aria-hidden="true"><path d={d} /></svg>;
const REFRESH = "M21 12a9 9 0 1 1-3-6.7M21 3v6h-6";
const MOON = "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z";
const SUN = "M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4L7 17M17 7l1.4-1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z";

const STATUS = {
  scrambling: "Apply the scramble on your cube",
  ready: "Scrambled. Timer starts on your first move",
  solving: "Solving…",
};

export function App({ storage }: { storage: Storage }) {
  const [methods, setMethods] = useState<Record<string, MethodDef>>({});
  const [method, setMethod] = useState(storage.getSetting("method") ?? "cfop");
  const [ll, setLL] = useState(storage.getSetting("ll") ?? "");
  const [autoLL, setAutoLL] = useState(storage.getSetting("autoLL") !== "0"); // on unless turned off
  const [orientation, setOrientation] = useState(storage.getSetting("orientation") ?? "");
  const [solves, setSolves] = useState<Solve[]>([]);
  const [tab, setTab] = useState<Tab>("solve");
  const [theme, setTheme] = useState<"dark" | "light">(() => (storage.getSetting("theme") as "dark" | "light" | null) ?? (matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark"));
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  // 1-3 switch tabs, N skips the scramble, T flips the theme; ignored while typing in a field or holding a modifier
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest("input, select, textarea")) return;
      const i = Number(e.key) - 1;
      if (i >= 0 && i < TABS.length) setTab(TABS[i][0]);
      else if (e.key === "n") keys.current.newScramble();
      else if (e.key === "t") keys.current.flipTheme();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, []);
  const flipTheme = () => { const t = theme === "dark" ? "light" : "dark"; storage.setSetting("theme", t); setTheme(t); };
  const keys = useRef({ newScramble: () => {}, flipTheme: () => {} });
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
  const settings = useRef({ method, lastLayer: llKey, orientation, steps, def, autoLL });
  settings.current = { method, lastLayer: llKey, orientation, steps, def, autoLL };

  const s = useSession(orientation, viz, (r) => {
    const { steps: chosen, def, autoLL, ...rest } = settings.current;
    const solve: Solve = { at: Date.now(), ...rest, ...r };
    // with auto-detect on, the last-layer approach is judged from the moves; the selected one is the fallback
    (autoLL && def ? detectLastLayer(solve, def).catch(() => null) : Promise.resolve(null)).then((found) => {
      const steps = found && def ? stepsFor(def, found) : chosen;
      if (found) solve.lastLayer = found;
      return segment(solve, steps).catch(() => null).then((phases) => ({ phases, steps }));
    }).then(({ phases, steps }) => {
      const done = phases ? { ...solve, phases } : solve;
      storage.saveSolve(done);
      setSolves((all) => [...all, done]);
      setSelected(null);
      // blunders and inaccuracies go straight into the trainer
      if (def && phases) analyse(done, def).then((a) => updateTrainer((t) => recordMine(addItems(t, suggestItems(done, steps, a, t.settings)), minePhases(done, steps, a))));
    });
  }, tap);

  // "Train" on a step: add the case (even if it was removed before, since this is a deliberate ask), then drill it
  const [request, setRequest] = useState<TrainRequest | null>(null);
  const train = (item: Item) => {
    updateTrainer((t) => addItems({ ...t, dismissed: t.dismissed.filter((d) => d !== item.id) }, [item]));
    setRequest((r) => ({ item, n: (r?.n ?? 0) + 1 }));
    setTab("trainer");
  };

  keys.current = { newScramble: s.newScramble, flipTheme };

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

  const clearAll = () => {
    if (!window.confirm(`Delete all ${solves.length} solves? This cannot be undone.`)) return;
    storage.clearSolves();
    setSolves([]);
    setSelected(null);
  };

  return (
    <div className="app">
      <header className="topbar">
        <h1>EaZZyTrainer</h1>
        <nav className="nav" aria-label="Sections">
          {TABS.map(([id, name], i) => (
            <button key={id} title={`${name} (${i + 1})`} className={tab === id ? "on" : ""} aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)}>{name}</button>
          ))}
        </nav>
        <div className="grow" />
        <div className="cubebar">
          {s.cube ? (
            <>
              <span>● {s.cube.name()}</span>
              <button onClick={s.reset} title="Tell the app your cube is solved right now (e.g. if it was mixed up when you connected). Same as turning D four times">Reset cube state</button>
              <button onClick={s.disconnect}>Disconnect</button>
            </>
          ) : (
            <button className="primary" onClick={s.connect}>Connect cube</button>
          )}
          <button className="icon" onClick={flipTheme} aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`} title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}>
            <Icon d={theme === "dark" ? SUN : MOON} />
          </button>
        </div>
      </header>
      {s.error && <p className="error">{s.error}</p>}

      <div className="solve" hidden={tab !== "solve"}>
        <aside className="side">
          <div className="card opts">
            <label>Method
              <select value={method} onChange={pick("method", setMethod)}>
                {Object.entries(methods).map(([id, m]) => <option key={id} value={id}>{m.name}</option>)}
              </select>
            </label>
            <label>Last layer (used when detection is off or unsure)
              <select value={llKey} onChange={pick("ll", setLL)}>
                {def && Object.entries(def.lastLayer.options).map(([id, st]) => <option key={id} value={id}>{st.map((x) => x.name).join(" / ")}</option>)}
              </select>
            </label>
            <label className="check"><input type="checkbox" checked={autoLL} onChange={(e) => { storage.setSetting("autoLL", e.target.checked ? "1" : "0"); setAutoLL(e.target.checked); }} /> Detect OLL+PLL or COLL+EPLL from my moves</label>
            <label>Solving orientation
              <select value={orientation} onChange={pick("orientation", setOrientation)}>
                {ORIENTATIONS.map((o) => <option key={o} value={o}>{o || "standard"}</option>)}
              </select>
            </label>
          </div>
          <div className="card">
            <div className="stats">
              <div><b>{formatTime(times.length ? Math.min(...times) : null)}</b><span>best</span></div>
              <div><b>{formatTime(ao(times, 5))}</b><span>ao5</span></div>
              <div><b>{formatTime(ao(times, 12))}</b><span>ao12</span></div>
              <div><b>{solves.length}</b><span>solves</span></div>
            </div>
          </div>
          <div className="card">
            <div className="scroll times">
              <table>
                <thead><tr><th /><th>Time</th><th>Moves</th><th>TPS</th></tr></thead>
                <tbody>
                  {[...solves].reverse().map((x) => (
                    <tr key={x.at} className={x.at === shown?.at ? "picked pick" : "pick"} title="Analyse this solve (shown under the timer)" tabIndex={0} onKeyDown={(e) => e.target === e.currentTarget && (e.key === "Enter" || e.key === " ") && (e.preventDefault(), setSelected(x.at))} onClick={() => setSelected(x.at)}>
                      <td>
                        <button className="x" aria-label="Delete this solve" title="Delete this solve" onClick={(e) => { e.stopPropagation(); window.confirm(`Delete ${formatTime(x.time)}?`) && remove(x.at); }}>✕</button>
                      </td>
                      <td>{formatTime(x.time)}</td><td>{x.moves.length}</td><td>{(x.moves.length / (x.time / 1000)).toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!solves.length && <p className="muted">No solves yet.</p>}
            </div>
          </div>
          <button className="danger" disabled={!solves.length} onClick={clearAll}>Clear all solves</button>
        </aside>

        <div className="center">
          <div className="card">
            <div className="scrambler">
              {s.scramble ? <Scramble text={s.scramble} phase={s.phase} idx={s.track.idx} undo={s.track.undo} /> : <div className="scramble">Generating scramble…</div>}
              <button className="icon" onClick={s.newScramble} aria-label="Next scramble" title="Skip to a new scramble (N)"><Icon d={REFRESH} /></button>
            </div>
          </div>
          <div className="card">
            <div className="stage">
              <div>
                <Timer phase={s.phase} startedAt={s.startedAt} lastTime={s.lastTime} />
                <div className="status">{s.cube ? STATUS[s.phase] : "Connect your cube to start"}</div>
              </div>
              <Viz api={viz} />
            </div>
          </div>
          {shown ? (
            <Breakdown
              solve={shown}
              def={methods[shown.method]}
              history={solves.filter((x) => x.method === shown.method && x.lastLayer === shown.lastLayer)}
              onTrain={train}
            />
          ) : <p className="muted">Solve something and its analysis shows up here.</p>}
        </div>
      </div>

      <div hidden={tab !== "trainer"}>
        <Trainer state={trainer} update={updateTrainer} rotation={orientation} tap={tap} connected={!!s.cube} request={request} />
      </div>

      <div hidden={tab !== "algs"}>
        <AlgReference trainer={{ state: trainer, update: updateTrainer }} />
      </div>

      <footer className="credits">
        <a href="https://github.com/cafox2003/EaZZy-Trainer" target="_blank" rel="noreferrer">EaZZyTrainer on GitHub</a> (GPL-3.0) ·
        Bluetooth cube connection, 3D cube and diagrams by <a href="https://github.com/cubing/cubing.js" target="_blank" rel="noreferrer">cubing.js</a> ·
        inspired by <a href="https://acubemy.com" target="_blank" rel="noreferrer">Acubemy</a> ·
        default algs from <a href="https://github.com/tao-yu/Alg-Trainer" target="_blank" rel="noreferrer">Tao Yu's Alg-Trainer</a>
      </footer>
    </div>
  );
}
