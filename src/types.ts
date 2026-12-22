// A piece set is described by the moves that disturb it: `any` = moved by at least one, `all` = moved by every one,
// `out` = not moved by any. Omitted = every piece of the orbit. All of a phase's conditions must hold.
export interface Cond {
  orbit: "EDGES" | "CORNERS";
  any?: string[];
  all?: string[];
  out?: string[];
  only?: "orientation"; // ignore which piece is there, check just that it is oriented
}

// `solved` omitted = the final step, which ends when the cube is solved. Conditions accumulate: a step also needs every earlier one.
export interface Step {
  name: string;
  solved?: Cond[];
  auf?: boolean; // the step counts as done if one U turn away from done
}

export interface MethodDef {
  name: string;
  phases: Step[];
  lastLayer: { default: string; options: Record<string, Step[]> };
}

export interface PhaseStat {
  name: string;
  end: number; // ms from the first move
  moves: number;
  pause: number; // ms between the previous phase ending and this one's first move
}

export interface Solve {
  at: number;
  time: number; // ms, first move to solved
  method: string;
  lastLayer: string;
  orientation: string; // whole-cube rotation the cube is held in, e.g. "x2 y"; "" = standard
  scramble: string;
  moves: { move: string; t: number }[]; // moves in the user's frame, t = ms from first move
  phases?: PhaseStat[]; // absent when the solve could not be segmented
}
