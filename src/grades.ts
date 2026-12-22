import type { Grade } from "./recommend";

// A symbol next to the word, so the grade never relies on color alone.
export const LABEL: Record<Grade, string> = { brilliant: "★ Brilliant", good: "✓ Good", inaccurate: "! Inaccurate", blunder: "✗ Blunder" };
