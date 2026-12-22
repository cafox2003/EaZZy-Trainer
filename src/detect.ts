import { holds, replay, resolve, segment, stepsFor } from "./segment";
import type { MethodDef, Solve } from "./types";

const AUF = ["", "U", "U'", "U2"];

/**
 * Which two-look last layer a solve used, judged by what the first alg left behind rather than by which algs were
 * named: if the corners are already solved (up to a U turn) once the layer is oriented, it was COLL then EPLL;
 * if not, OLL then PLL. null when it cannot be told (a skipped step, a single-alg last layer, a method without both).
 */
export async function detectLastLayer(solve: Pick<Solve, "scramble" | "orientation" | "moves">, def: MethodDef): Promise<"coll-epll" | "oll-pll" | null> {
  if (!def.lastLayer.options["oll-pll"] || !def.lastLayer.options["coll-epll"]) return null;
  const steps = stepsFor(def, "oll-pll");
  const phases = await segment(solve, steps);
  if (!phases) return null;
  const oll = steps.findIndex((s) => s.name === "OLL"), pll = steps.findIndex((s) => s.name === "PLL");
  const o = phases.find((p) => p.group === oll), p = phases.find((x) => x.group === pll);
  if (!o?.moves || !p?.moves) return null;

  const upTo = phases.slice(0, phases.indexOf(o) + 1).reduce((n, x) => n + x.moves, 0);
  const { solved, ref, states } = await replay(solve);
  const corners = resolve(solved, [{ orbit: "CORNERS", any: ["U"] }]);
  return AUF.some((a) => holds(ref, states[upTo].applyAlg(a), corners)) ? "coll-epll" : "oll-pll";
}
