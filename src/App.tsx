import { useEffect, useRef, useState } from "react";
import { connectSmartPuzzle, type BluetoothPuzzle } from "cubing/bluetooth";
import { randomScrambleForEvent } from "cubing/scramble";
import { loadMethods } from "./data";
import type { MethodDef, Solve } from "./types";
import type { Storage } from "./storage";

const FACES = ["F", "R", "B", "L"]; // shortcut: stored only, not yet applied to moves; apply when gyro-less cubes need remapping

export function App({ storage }: { storage: Storage }) {
  const [methods, setMethods] = useState<Record<string, MethodDef>>({});
  const [method, setMethod] = useState(storage.getSetting("method") ?? "cfop");
  const [ll, setLL] = useState(storage.getSetting("ll") ?? "");
  const [face, setFace] = useState(storage.getSetting("face") ?? "F");
  const [cube, setCube] = useState<BluetoothPuzzle>();
  const [scramble, setScramble] = useState("");
  const [moves, setMoves] = useState<Solve["moves"]>([]);
  const [solves, setSolves] = useState<Solve[]>([]);
  const [error, setError] = useState("");
  const start = useRef(0);

  useEffect(() => {
    loadMethods().then(setMethods).catch((e) => setError(String(e)));
    storage.loadSolves().then(setSolves);
  }, [storage]);

  const def = methods[method];
  const llKey = def && ll in def.lastLayer.options ? ll : def?.lastLayer.default;

  const connect = () =>
    connectSmartPuzzle()
      .then((c) => {
        c.addAlgLeafListener((e) => {
          const t = e.timeStamp;
          if (!start.current) start.current = t;
          setMoves((m) => [...m, { move: e.latestAlgLeaf.toString(), t: t - start.current }]);
        });
        setCube(c);
      })
      .catch((e) => setError(String(e)));

  const newScramble = async () => {
    setScramble((await randomScrambleForEvent("333")).toString());
    setMoves([]);
    start.current = 0;
  };

  const finish = async () => {
    const s: Solve = { at: Date.now(), method, lastLayer: llKey ?? "", executionFace: face, scramble, moves };
    await storage.saveSolve(s);
    setSolves((all) => [...all, s]);
    setMoves([]);
    start.current = 0;
  };

  const pick = <T extends string>(key: string, set: (v: T) => void) => (v: T) => (storage.setSetting(key, v), set(v));

  return (
    <main style={{ fontFamily: "sans-serif", maxWidth: 640, margin: "2rem auto" }}>
      <h1>Cube Trainer</h1>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      <p>
        <button onClick={connect} disabled={!!cube}>{cube ? `Connected: ${cube.name()}` : "Connect cube"}</button>{" "}
        {cube && <button onClick={() => (cube.disconnect(), setCube(undefined))}>Disconnect</button>}
      </p>
      <p>
        Method{" "}
        <select value={method} onChange={(e) => pick("method", setMethod)(e.target.value)}>
          {Object.entries(methods).map(([id, m]) => <option key={id} value={id}>{m.name}</option>)}
        </select>{" "}
        Last layer{" "}
        <select value={llKey} onChange={(e) => pick("ll", setLL)(e.target.value)}>
          {def && Object.entries(def.lastLayer.options).map(([id, steps]) => <option key={id} value={id}>{steps.join(" / ")}</option>)}
        </select>{" "}
        Execution face{" "}
        <select value={face} onChange={(e) => pick("face", setFace)(e.target.value)}>
          {FACES.map((f) => <option key={f}>{f}</option>)}
        </select>
      </p>
      <p><button onClick={newScramble}>New scramble</button> <code>{scramble}</code></p>
      <p>Moves ({moves.length}): <code>{moves.map((m) => m.move).join(" ")}</code></p>
      <button onClick={finish} disabled={!moves.length}>Save solve</button>
      <h2>Solves: {solves.length}</h2>
    </main>
  );
}
