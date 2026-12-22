import type { KPattern } from "cubing/kpuzzle";

/**
 * Serialized sticker mask that shows only the bottom-layer pieces and dims the rest. Turned x2 (yellow on top) those pieces
 * are the ones on top. The mask follows pieces, not positions, so it cannot be the library's own "COLL"/"LL" masks.
 * `oriented`: edges show only their top sticker (as in COLL), `full`: every sticker. Pieces that are shown use the regular style:
 * the library's dim and "ignoriented" styles draw yellow as a muddy olive-orange (#888800).
 */
export function bottomLayerMask(solved: KPattern, edges: "oriented" | "full"): string {
  const inD = (orbit: "EDGES" | "CORNERS") => solved.applyMove("D").patternData[orbit].pieces.map((p, i) => p !== i);
  const edge = edges === "oriented" ? "O" : "-";
  return [
    `EDGES:${inD("EDGES").map((d) => (d ? edge : "D")).join("")}`,
    `CORNERS:${inD("CORNERS").map((d) => (d ? "-" : "D")).join("")}`,
    `CENTERS:------`,
  ].join(",");
}
