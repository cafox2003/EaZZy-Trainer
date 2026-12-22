import { useEffect, useRef, useState } from "react";
import { Alg } from "cubing/alg";
import { TwistyPlayer } from "cubing/twisty";
import { loadAlgs } from "./data";
import { Section } from "./Section";
import type { Storage } from "./storage";
import type { Entry } from "./cases";

const SETS = [{ id: "coll", name: "COLL" }]; // add sets here as their alg files get filled in

// Top view of the case: the position the first alg solves, corners only.
function CaseDiagram({ alg }: { alg: string }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const p = new TwistyPlayer({
      puzzle: "3x3x3", visualization: "experimental-2D-LL", experimentalStickering: "COLL", controlPanel: "none", background: "none",
      experimentalSetupAlg: new Alg(alg).invert(), alg: "",
    });
    p.style.width = p.style.height = "110px";
    host.current!.append(p);
    return () => p.remove();
  }, [alg]);
  return <div ref={host} />;
}

export function AlgReference({ storage }: { storage: Storage }) {
  const [set, setSet] = useState(SETS[0].id);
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
            <CaseDiagram alg={c.algs[0]} />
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
