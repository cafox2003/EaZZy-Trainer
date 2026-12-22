import { useEffect, useRef } from "react";
import { TwistyPlayer } from "cubing/twisty";

export interface VizApi { setup(scramble: string): void; move(m: string): void }

export function Viz({ api }: { api: { current: VizApi | null } }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const p = new TwistyPlayer({ puzzle: "3x3x3", controlPanel: "none", background: "none", hintFacelets: "none" });
    p.style.width = p.style.height = "100%";
    host.current!.append(p);
    api.current = {
      setup: (s) => { p.experimentalSetupAlg = s; p.alg = ""; },
      move: (m) => p.experimentalAddMove(m, { cancel: false }),
    };
    return () => { p.remove(); api.current = null; };
  }, [api]);
  return <div ref={host} className="viz" />;
}
