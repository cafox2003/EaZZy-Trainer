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

const QUARTER_TURNS = ["U", "U'", "D", "D'", "L", "L'", "R", "R'", "F", "F'", "B", "B'"];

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
    pattern: null as KPattern | null, tracker: null as Tracker | null, t0: 0, lastTs: 0, recent: [] as string[], cube: null as BluetoothPuzzle | null, moves: [] as Result["moves"], rotation, activeRot: "", onSolve,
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

  const resetRef = useRef(() => {});
  const handle = useCallback((raw: string, timeStamp: number) => {
    const c = s.current;
    if (!c.pattern) return;
    c.lastTs = timeStamp;
    c.pattern = c.pattern.applyMove(raw); // state is tracked in the cube's own frame, so rotation never affects it
    if (tap.current?.(raw, timeStamp)) return; // drilling in the trainer: the physical cube is not part of the session

    // four turns of D the same way (D D D D, or D2 D2): "my cube is solved now", unless a solve is running
    c.recent = [...c.recent, raw].slice(-4);
    if (c.phase !== "solving" && c.recent.length === 4 && c.recent.every((m) => m === c.recent[0] && m[0] === "D")) {
      c.recent = [];
      resetRef.current();
      return;
    }
    const move = remapMove(raw, c.activeRot); // activeRot is "" while scrambling
    viz.current?.move(move);

    if (c.phase === "scrambling") {
      c.tracker!.move(move);
      setTrack({ idx: c.tracker!.idx, undo: c.tracker!.undo() });
      if (c.pattern.isIdentical(c.target!)) { setActiveRot(c.rotation); go("ready"); }
      return;
    }
    if (c.phase === "ready") {
      c.t0 = timeStamp;
      c.moves = [];
      setStartedAt(performance.now());
      go("solving");
    }
    c.moves.push({ move, t: timeStamp - c.t0 });
    if (c.pattern.isIdentical(c.solved!)) {
      const time = timeStamp - c.t0;
      setLastTime(time);
      c.onSolve({ time, moves: c.moves, scramble: c.scramble });
      newScramble();
    }
  }, [viz, newScramble, tap]);

  // A move now and then goes missing on the way from the cube (the app then waits for a move that was already made).
  // The cube also reports its real state, so once it has been quiet for a moment, any single move that explains the
  // difference is replayed as if it had arrived. It never changes the state to anything else.
  const checking = useRef(0);
  const settle = useCallback(() => {
    clearTimeout(checking.current);
    checking.current = window.setTimeout(async () => {
      const c = s.current;
      try {
        for (let round = 0; round < 2 && c.cube?.getPattern && c.pattern && !tap.current; round++) {
          const real = await c.cube.getPattern();
          if (!c.pattern || real.isIdentical(c.pattern)) return;
          const missing = QUARTER_TURNS.find((m) => c.pattern!.applyMove(m).isIdentical(real));
          if (!missing) return;
          handle(missing, c.lastTs + 1);
        }
      } catch { /* getPattern is not available on every cube; nothing to fix then */ }
    }, 400);
  }, [handle, tap]);
  const onMove = useCallback((e: { latestAlgLeaf: { toString(): string }; timeStamp: number }) => {
    handle(e.latestAlgLeaf.toString(), e.timeStamp);
    settle();
  }, [handle, settle]);

  useEffect(() => { newScramble(); }, [newScramble]);

  // changing the orientation while "ready" re-turns the cube; during a solve it applies from the next one
  useEffect(() => { if (s.current.phase === "ready") setActiveRot(rotation); }, [rotation]); // eslint-disable-line react-hooks/exhaustive-deps

  const connect = () =>
    connectSmartPuzzle().then((p) => { p.addAlgLeafListener(onMove); s.current.cube = p; setCube(p); setError(""); }).catch((e) => setError(String(e)));
  // The cube is solved right now: forget its tracked state but keep the current scramble.
  const reset = () => {
    const c = s.current;
    if (!c.solved) return;
    c.pattern = c.solved;
    c.activeRot = "";
    viz.current?.reset();
    begin(c.scramble);
  };
  resetRef.current = reset;
  const disconnect = () => { cube?.disconnect(); s.current.cube = null; setCube(undefined); };

  return { phase, scramble, cube, startedAt, lastTime, error, track, reset, connect, disconnect, newScramble };
}
