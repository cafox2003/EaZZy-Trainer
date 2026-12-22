// A gyro-less cube reports moves on its own faces. If it is held rotated by `rotation`
// (cubing notation, e.g. "x2 y"), body face F actually sits where the user sees another face.
const CYCLES: Record<string, string> = { x: "FUBD", y: "FLBR" }; // each face moves to the next one

const step = (face: string, axis: string) => {
  const c = CYCLES[axis];
  const i = c.indexOf(face);
  return i < 0 ? face : c[(i + 1) % 4];
};

function rotateFace(face: string, rotation: string): string {
  for (const r of rotation.split(/\s+/).filter(Boolean)) {
    const turns = r.endsWith("2") ? 2 : r.endsWith("'") ? 3 : 1;
    for (let i = 0; i < turns; i++) face = step(face, r[0]);
  }
  return face;
}

/** Body-frame move ("F'", "R") -> move in the frame the user sees. */
export const remapMove = (move: string, rotation: string) => rotateFace(move[0], rotation) + move.slice(1);

export const rotationString = (x: string, y: string) => [x, y].filter(Boolean).join(" ");

const invertTurn = (r: string) => (r.endsWith("2") ? r : r.endsWith("'") ? r[0] : `${r}'`);
export const invertRotation = (rotation: string) => rotation.split(/\s+/).filter(Boolean).reverse().map(invertTurn).join(" ");
