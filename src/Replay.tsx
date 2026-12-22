import { useEffect, useRef } from "react";
import { TwistyPlayer } from "cubing/twisty";
import { compressMoves } from "./moves";
import type { Solve } from "./types";

// Scramble in standard orientation, turn to the solving orientation, then the solve's moves as the user saw them.
// With `range`, the cube is put in the state before that stretch of moves and just that stretch is played.
export function Replay({ solve, range }: { solve: Solve; range?: [number, number] }) {
  const [from, to] = range ?? [0, solve.moves.length];
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const p = new TwistyPlayer({
      puzzle: "3x3x3", background: "none", hintFacelets: "none", controlPanel: "bottom-row", tempoScale: 1.5,
      experimentalSetupAlg: `${solve.scramble} ${solve.orientation} ${compressMoves(solve.moves.slice(0, from).map((m) => m.move)).join(" ")}`,
      alg: compressMoves(solve.moves.slice(from, to).map((m) => m.move)).join(" "),
    });
    p.style.width = "100%";
    p.style.height = "320px";
    host.current!.append(p);
    return () => p.remove();
  }, [solve, from, to]);
  return <div ref={host} />;
}
