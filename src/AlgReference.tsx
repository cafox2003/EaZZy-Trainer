import { useEffect, useRef, useState } from "react";
import { Alg } from "cubing/alg";
import { cube3x3x3 } from "cubing/puzzles";
import { ExperimentalSVGAnimator } from "cubing/twisty";
import { loadAlgs } from "./data";
import { bottomLayerMask } from "./mask";
import { Section } from "./Section";
import type { Storage } from "./storage";
import type { Entry } from "./cases";
import { addItems, algItem, SET_GOAL, type TrainerHandle } from "./trainer";

const SETS = [
  { id: "oll", name: "OLL", edges: "top" },
  { id: "coll", name: "COLL", edges: "oriented" },
  { id: "pll", name: "PLL", edges: "full" },
  { id: "epll", name: "EPLL", edges: "full" },
] as const; // add sets here as their alg files get filled in

// cubing names the sticker colors; these are clearer for red-green color blindness (lighter orange, darker bluish green, darker red).
const SIDE: Record<string, string> = {
  limegreen: "#009e73",
  orange: "#ffa51f",
  red: "#c0262d",
};

function recolor(svg: SVGElement) {
  for (const stop of svg.querySelectorAll("stop")) {
    const fill = SIDE[stop.getAttribute("stop-color") ?? ""];
    if (fill) stop.setAttribute("stop-color", fill);
  }
}

// Top view of the case the first alg solves, yellow on top (x2), showing only the last layer.
export function CaseDiagram({ alg, edges }: { alg: string; edges: "oriented" | "full" | "top" }) {
  const host = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let wrapper: HTMLElement | undefined;
    let live = true;
    Promise.all([cube3x3x3.kpuzzle(), cube3x3x3.llSVG!()]).then(([kp, source]) => {
      if (!live) return;
      const svg = new ExperimentalSVGAnimator(kp, source, bottomLayerMask(kp.defaultPattern(), edges));
      svg.drawPattern(kp.defaultPattern().applyAlg(`x2 ${new Alg(alg).invert()}`));
      svg.svgElement.style.width = svg.svgElement.style.height = "110px";
      wrapper = svg.wrapperElement;
      host.current!.append(wrapper);
      recolor(svg.svgElement);
    });
    return () => { live = false; wrapper?.remove(); };
  }, [alg, edges]);
  return <div ref={host} style={{ width: 110, height: 110, flex: "none" }} />; // flex: none, or long algs squeeze the diagram
}

export function AlgReference({ trainer }: { trainer: TrainerHandle }) {
  const [set, setSet] = useState<string>(SETS[0].id);
  const edges = SETS.find((s) => s.id === set)!.edges;
  const [entries, setEntries] = useState<Entry[]>([]);
  const [error, setError] = useState("");
  useEffect(() => { loadAlgs(set).then(setEntries).catch((e) => setError(String(e))); }, [set]);

  const cases = [...new Set(entries.map((e) => e.name))].map((name) => ({ name, algs: entries.filter((e) => e.name === name).map((e) => e.alg) }));
  return (
    <Section title="Algorithm reference">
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
            <div className="algs">
              <b>{c.name}</b>
              {c.algs.map((a) => <div key={a} className="mono">{a}</div>)}
              {(trainer.state.mine[`${set}:${c.name}`] ?? []).map((m) => <div key={m.alg} className="mono mine" title="Your own alg, picked up from your solves">{m.alg} <span>you ×{m.n}</span></div>)}
              {trainer.state.items.some((i) => i.id === `${set}:${c.name}`)
                ? <span className="muted">In trainer</span>
                : <button onClick={() => trainer.update((t) => addItems({ ...t, dismissed: t.dismissed.filter((d) => d !== `${set}:${c.name}`) }, [algItem(set, c.name, c.algs, SET_GOAL[set])]))}>+ Train</button>}
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}
