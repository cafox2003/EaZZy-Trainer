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
  // Alg set in data/algs/ whose cases this step's starting position can be looked up in, and what its algs finish: just the corners, the whole cube, or only the orientation of the last layer (F2L intact).
  algs?: { set: string; solves: "corners" | "all" | "orientation" };
  // Splits the step into one phase per unit (e.g. F2L pairs): unit k ends when k units have been solved for good.
  parts?: { units: { name: string; solved: Cond[] }[] };
}

export interface MethodDef {
  name: string;
  phases: Step[];
  lastLayer: { default: string; options: Record<string, Step[]> };
  // Enables F2L pair recommendations: the moves a solution may use, and half turns allowed only when nothing shorter-without exists.
  f2lMoves?: string[];
  f2lFallback?: string[];
}

export interface PhaseStat {
  name: string;
  group?: number; // index of the method step this phase belongs to (pairs share their step's)
  part?: number; // 1-based unit number for phases made by splitting a step into parts
  pair?: string; // which unit (e.g. "FR") this part finished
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
