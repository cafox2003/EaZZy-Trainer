import { useCallback, useEffect, useRef, useState } from "react";
import { connectSmartPuzzle, type BluetoothPuzzle } from "cubing/bluetooth";
import { randomScrambleForEvent } from "cubing/scramble";
import { cube3x3x3 } from "cubing/puzzles";
import type { KPattern } from "cubing/kpuzzle";
import { invertRotation, remapMove } from "./orientation";
import type { VizApi } from "./Viz";
import { Tracker, parseScramble } from "./scramble";
import type { Solve } from "./types";

// While set, the handler gets every cube move first; returning true keeps the session from acting on it (the trainer uses this).
export type Tap = { current: ((raw: string, timeStamp: number) => boolean) | null };

export type Phase = "scrambling" | "ready" | "solving";
type Result = Pick<Solve, "time" | "moves" | "scramble">;

// The tracked pattern mirrors the physical cube. It starts solved; use reset() if the cube was mixed up when connected.
export function useSession(rotation: string, viz: { current: VizApi | null }, onSolve: (r: Result) => void, tap: Tap) {
  const [phase, setPhase] = useState<Phase>("scrambling");
  const [scramble, setScramble] = useState("");
  const [cube, setCube] = useState<BluetoothPuzzle>();
  const [startedAt, setStartedAt] = useState(0); // performance.now() of first move
  const [lastTime, setLastTime] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [track, setTrack] = useState({ idx: 0, undo: [] as string[] });

  const s = useRef({
    phase: "scrambling" as Phase, scramble: "", solved: null as KPattern | null, target: null as KPattern | null,
    pattern: null as KPattern | null, tracker: null as Tracker | null, t0: 0, moves: [] as Result["moves"], rotation, activeRot: "", onSolve,
  });
  s.current.rotation = rotation;
  s.current.onSolve = onSolve;

  const go = (p: Phase) => { s.current.phase = p; setPhase(p); };

  // The cube is scrambled in standard orientation, then turned (here and in the 3D view) to the solving orientation.
  const turnView = (rot: string) => rot.split(/\s+/).filter(Boolean).forEach((r) => viz.current?.move(r));
  const setActiveRot = (rot: string) => {
    const c = s.current;
    turnView(invertRotation(c.activeRot));
    turnView(rot);
    c.activeRot = rot;
  };

  // Start following `scramble` from the tracked cube state.
  const begin = (scramble: string) => {
    const c = s.current;
    c.pattern ??= c.solved;
    c.scramble = scramble;
    c.target = c.pattern!.applyAlg(scramble);
    c.tracker = new Tracker(parseScramble(scramble).steps);
    c.moves = [];
    setTrack({ idx: 0, undo: [] });
    setScramble(scramble);
    go("scrambling");
  };

  const newScramble = useCallback(async () => {
    const c = s.current;
    c.solved ??= (await cube3x3x3.kpuzzle()).defaultPattern();
    setActiveRot("");
    begin((await randomScrambleForEvent("333")).toString());
  }, [viz]); // eslint-disable-line react-hooks/exhaustive-deps

  const onMove = useCallback((e: { latestAlgLeaf: { toString(): string }; timeStamp: number }) => {
    const c = s.current;
    if (!c.pattern) return;
    const raw = e.latestAlgLeaf.toString();
    c.pattern = c.pattern.applyMove(raw); // state is tracked in the cube's own frame, so rotation never affects it
    if (tap.current?.(raw, e.timeStamp)) return; // drilling in the trainer: the physical cube is not part of the session
    const move = remapMove(raw, c.activeRot); // activeRot is "" while scrambling
    viz.current?.move(move);

    if (c.phase === "scrambling") {
      c.tracker!.move(move);
      setTrack({ idx: c.tracker!.idx, undo: c.tracker!.undo() });
      if (c.pattern.isIdentical(c.target!)) { setActiveRot(c.rotation); go("ready"); }
      return;
    }
    if (c.phase === "ready") {
      c.t0 = e.timeStamp;
      c.moves = [];
      setStartedAt(performance.now());
      go("solving");
    }
    c.moves.push({ move, t: e.timeStamp - c.t0 });
    if (c.pattern.isIdentical(c.solved!)) {
      const time = e.timeStamp - c.t0;
      setLastTime(time);
      c.onSolve({ time, moves: c.moves, scramble: c.scramble });
      newScramble();
    }
  }, [viz, newScramble, tap]);

  useEffect(() => { newScramble(); }, [newScramble]);

  // changing the orientation while "ready" re-turns the cube; during a solve it applies from the next one
  useEffect(() => { if (s.current.phase === "ready") setActiveRot(rotation); }, [rotation]); // eslint-disable-line react-hooks/exhaustive-deps

  const connect = () =>
    connectSmartPuzzle().then((p) => { p.addAlgLeafListener(onMove); setCube(p); setError(""); }).catch((e) => setError(String(e)));
  // The cube is solved right now: forget its tracked state but keep the current scramble.
  const reset = () => {
    const c = s.current;
    if (!c.solved) return;
    c.pattern = c.solved;
    c.activeRot = "";
    viz.current?.reset();
    begin(c.scramble);
  };
  const disconnect = () => { cube?.disconnect(); setCube(undefined); };

  return { phase, scramble, cube, startedAt, lastTime, error, track, reset, connect, disconnect, newScramble };
}
