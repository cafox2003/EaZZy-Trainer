import { useEffect, useRef, useState } from "react";
import { Alg } from "cubing/alg";
import { cube3x3x3 } from "cubing/puzzles";
import { ExperimentalSVGAnimator } from "cubing/twisty";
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

// cubing names the sticker colors; these are clearer for red-green color blindness (lighter orange, darker bluish green, darker red),
// and each side sticker also gets its initial so color is never the only cue.
const SIDE: Record<string, { fill: string; letter: string }> = {
  limegreen: { fill: "#009e73", letter: "G" },
  orange: { fill: "#ffa51f", letter: "O" },
  red: { fill: "#c0262d", letter: "R" },
  "rgb(34, 102, 255)": { fill: "#2f6bff", letter: "B" },
};
const SVG_NS = "http://www.w3.org/2000/svg";

function recolor(svg: SVGElement) {
  const stopColor = (el: Element) => el.getAttribute("stop-color") ?? "";
  try {
    for (const el of svg.querySelectorAll<SVGGraphicsElement>("[id]")) {
      const grad = /url\(["']?#([^)"']+)/.exec(el.getAttribute("style") ?? "")?.[1];
      const stop = grad && svg.querySelector(`[id="${grad}"] stop`);
      const side = stop && SIDE[stopColor(stop)];
      if (!side) continue;
      const box = el.getBBox();
      const text = document.createElementNS(SVG_NS, "text");
      text.textContent = side.letter;
      text.setAttribute("x", String(box.x + box.width / 2));
      text.setAttribute("y", String(box.y + box.height / 2));
      text.setAttribute("text-anchor", "middle");
      text.setAttribute("dominant-baseline", "central");
      text.setAttribute("font-size", String(Math.min(box.width, box.height) * 0.7));
      text.setAttribute("font-weight", "700");
      text.setAttribute("font-family", "system-ui, sans-serif");
      text.setAttribute("fill", "#10131a");
      text.setAttribute("pointer-events", "none");
      if (el.hasAttribute("transform")) text.setAttribute("transform", el.getAttribute("transform")!);
      el.parentNode!.insertBefore(text, el.nextSibling);
    }
  } catch { /* labels are a bonus; the colors still work without them */ }
  for (const stop of svg.querySelectorAll("stop")) {
    const side = SIDE[stopColor(stop)];
    if (side) stop.setAttribute("stop-color", side.fill);
  }
}

// Top view of the case the first alg solves, yellow on top (x2), showing only the last layer.
function CaseDiagram({ alg, edges }: { alg: string; edges: "oriented" | "full" }) {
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
      recolor(svg.svgElement); // after appending: label placement needs the SVG laid out
    });
    return () => { live = false; wrapper?.remove(); };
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
