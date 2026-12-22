export interface MethodDef {
  name: string;
  phases: string[];
  lastLayer: { default: string; options: Record<string, string[]> };
}

export interface Solve {
  at: number;
  method: string;
  lastLayer: string;
  executionFace: string;
  scramble: string;
  moves: { move: string; t: number }[]; // t = ms from first move
}
