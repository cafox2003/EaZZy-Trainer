import { useEffect, useRef } from "react";
import { TwistyPlayer } from "cubing/twisty";
import { compressMoves } from "./moves";
import type { Solve } from "./types";

// Scramble in standard orientation, turn to the solving orientation, then the solve's moves as the user saw them.
export function Replay({ solve }: { solve: Solve }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const p = new TwistyPlayer({
      puzzle: "3x3x3", background: "none", hintFacelets: "none", controlPanel: "bottom-row", tempoScale: 1.5,
      experimentalSetupAlg: `${solve.scramble} ${solve.orientation}`,
      alg: compressMoves(solve.moves.map((m) => m.move)).join(" "),
    });
    p.style.width = "100%";
    p.style.height = "320px";
    host.current!.append(p);
    return () => p.remove();
  }, [solve]);
  return <div ref={host} />;
}
