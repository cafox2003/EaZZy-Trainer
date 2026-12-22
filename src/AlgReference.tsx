import { useEffect, useRef, useState } from "react";
import { Alg } from "cubing/alg";
import { cube3x3x3 } from "cubing/puzzles";
import { TwistyPlayer } from "cubing/twisty";
import { loadAlgs } from "./data";
import { bottomLayerMask } from "./mask";
import { Section } from "./Section";
import type { Storage } from "./storage";
import type { Entry } from "./cases";

const SETS = [
  { id: "coll", name: "COLL", edges: "oriented" },
  { id: "pll", name: "PLL", edges: "full" },
  { id: "epll", name: "EPLL", edges: "full" },
] as const; // add sets here as their alg files get filled in

// Top view of the case the first alg solves, yellow on top (x2), showing only the last layer.
function CaseDiagram({ alg, edges }: { alg: string; edges: "oriented" | "full" }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let player: TwistyPlayer | undefined;
    let live = true;
    cube3x3x3.kpuzzle().then((kp) => {
      if (!live) return;
      player = new TwistyPlayer({
        puzzle: "3x3x3", visualization: "experimental-2D-LL", controlPanel: "none", background: "none",
        experimentalStickeringMaskOrbits: bottomLayerMask(kp.defaultPattern(), edges),
        experimentalSetupAlg: `x2 ${new Alg(alg).invert()}`, alg: "",
      });
      player.style.width = player.style.height = "110px";
      host.current!.append(player);
    });
    return () => { live = false; player?.remove(); };
  }, [alg, edges]);
  return <div ref={host} style={{ width: 110, height: 110 }} />;
}

export function AlgReference({ storage }: { storage: Storage }) {
  const [set, setSet] = useState<string>(SETS[0].id);
  const edges = SETS.find((s) => s.id === set)!.edges;
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState("");
  useEffect(() => { loadAlgs(set).then(setEntries).catch((e) => setError(String(e))); }, [set]);

  const cases = [...new Set(entries.map((e) => e.name))].map((name) => ({ name, algs: entries.filter((e) => e.name === name).map((e) => e.alg) }));
  return (
    <Section id="algs" title="Algorithm reference" storage={storage}>
      <div className="row" style={{ marginBottom: ".75rem" }}>
        <label>Set
          <select value={set} onChange={(e) => setSet(e.target.value)}>{SETS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        </label>
        <span className="muted">{cases.length} cases</span>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="cases">
        {cases.map((c) => (
          <div key={c.name} className="case">
            <CaseDiagram alg={c.algs[0]} edges={edges} />
            <div>
              <b>{c.name}</b>
              {c.algs.map((a) => <div key={a} className="mono">{a}</div>)}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}
