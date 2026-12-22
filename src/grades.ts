import type { Grade } from "./recommend";

// A symbol next to the word, so the grade never relies on color alone.
export const LABEL: Record<Grade, string> = { brilliant: "★ Brilliant", good: "✓ Good", inaccurate: "! Inaccurate", blunder: "✗ Blunder" };

/** A step that leaves the next one with nothing to do (a pair that also solves the next pair, COLL that solves EPLL) is brilliant, whatever its length. */
export function withSkip<G extends Grade | null | undefined>(g: G, phases: { moves: number }[] | undefined, i: number): G | "brilliant" {
  return g && phases && i < phases.length - 1 && phases[i + 1].moves === 0 ? "brilliant" : g;
}
