export interface MethodDef {
  name: string;
  phases: string[];
  lastLayer: { default: string; options: Record<string, string[]> };
}

export interface Solve {
  at: number;
  time: number; // ms, first move to solved
  method: string;
  lastLayer: string;
  orientation: string; // whole-cube rotation the cube is held in, e.g. "x2 y"; "" = standard
  scramble: string;
  moves: { move: string; t: number }[]; // moves in the user's frame, t = ms from first move
}
