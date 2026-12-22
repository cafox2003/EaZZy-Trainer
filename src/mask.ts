import type { KPattern } from "cubing/kpuzzle";
import type { ExperimentalSVGAnimator } from "cubing/twisty";

export type StickeringMask = NonNullable<ConstructorParameters<typeof ExperimentalSVGAnimator>[2]>;
type Facelet = "regular" | "dim" | "ignored";

/**
 * Sticker mask that shows only the bottom-layer pieces and dims the rest. Turned x2 (yellow on top) those pieces
 * are the ones on top. The mask follows pieces, not positions, so it cannot be the library's own "COLL"/"LL" masks.
 * `oriented`: edges show only their top sticker (as in COLL), `full`: every sticker. Shown pieces use the regular style:
 * the library's dim style draws yellow as a muddy olive-orange (#888800).
 */
export function bottomLayerMask(solved: KPattern, edges: "oriented" | "full"): StickeringMask {
  const inD = (orbit: "EDGES" | "CORNERS") => solved.applyMove("D").patternData[orbit].pieces.map((p, i) => p !== i);
  const piece = (facelets: Facelet[]) => ({ facelets } as StickeringMask["orbits"][string]["pieces"][number]);
  const all = (f: Facelet) => piece([f, f, f, f, f]);
  const edge = edges === "oriented" ? piece(["regular", "ignored", "ignored", "ignored", "ignored"]) : all("regular");
  return {
    orbits: {
      EDGES: { pieces: inD("EDGES").map((d) => (d ? edge : all("dim"))) },
      CORNERS: { pieces: inD("CORNERS").map((d) => (d ? all("regular") : all("dim"))) },
      CENTERS: { pieces: Array.from({ length: 6 }, () => all("regular")) },
    },
  };
}
