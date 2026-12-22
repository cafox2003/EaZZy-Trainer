import { useCallback, useEffect, useRef, useState } from "react";
import { connectSmartPuzzle, type BluetoothPuzzle } from "cubing/bluetooth";
import { randomScrambleForEvent } from "cubing/scramble";
import { cube3x3x3 } from "cubing/puzzles";
import type { KPattern } from "cubing/kpuzzle";
import { remapMove } from "./orientation";
import type { VizApi } from "./Viz";
import type { Solve } from "./types";

export type Phase = "scrambling" | "ready" | "solving";
type Result = Pick<Solve, "time" | "moves" | "scramble">;

// Assumes the physical cube is solved whenever a scramble starts (true after a solve; use Skip to resync).
export function useSession(rotation: string, viz: { current: VizApi | null }, onSolve: (r: Result) => void) {
  const [phase, setPhase] = useState<Phase>("scrambling");
  const [scramble, setScramble] = useState("");
  const [cube, setCube] = useState<BluetoothPuzzle>();
  const [startedAt, setStartedAt] = useState(0); // performance.now() of first move
  const [lastTime, setLastTime] = useState<number | null>(null);
  const [error, setError] = useState("");

  const s = useRef({
    phase: "scrambling" as Phase, scramble: "", solved: null as KPattern | null, target: null as KPattern | null,
    pattern: null as KPattern | null, t0: 0, moves: [] as Result["moves"], rotation, onSolve,
  });
  s.current.rotation = rotation;
  s.current.onSolve = onSolve;

  const go = (p: Phase) => { s.current.phase = p; setPhase(p); };

  const newScramble = useCallback(async () => {
    const c = s.current;
    c.solved ??= (await cube3x3x3.kpuzzle()).defaultPattern();
    const alg = await randomScrambleForEvent("333");
    c.scramble = alg.toString();
    c.target = c.solved.applyAlg(alg);
    c.pattern = c.solved;
    c.moves = [];
    viz.current?.setup(c.scramble);
    setScramble(c.scramble);
    go("scrambling");
  }, [viz]);

  const onMove = useCallback((e: { latestAlgLeaf: { toString(): string }; timeStamp: number }) => {
    const c = s.current;
    if (!c.pattern) return;
    const move = remapMove(e.latestAlgLeaf.toString(), c.rotation);
    c.pattern = c.pattern.applyMove(move);
    viz.current?.move(move);

    if (c.phase === "scrambling") {
      if (c.pattern.isIdentical(c.target!)) go("ready");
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
  }, [viz, newScramble]);

  useEffect(() => { newScramble(); }, [newScramble]);

  const connect = () =>
    connectSmartPuzzle().then((p) => { p.addAlgLeafListener(onMove); setCube(p); setError(""); }).catch((e) => setError(String(e)));
  const disconnect = () => { cube?.disconnect(); setCube(undefined); };

  return { phase, scramble, cube, startedAt, lastTime, error, connect, disconnect, newScramble };
}
