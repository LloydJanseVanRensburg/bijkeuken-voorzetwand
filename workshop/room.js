// The room's shell as plain geometry, shared by the Workshop and the 3D build page (no three.js here).
// room.features are things in or on a wall: windows, doors, recesses (a wall further back) and build-outs
// (a wall further forward). Each sits on one wall, measured along it (`a`) and up from the floor (`y`).
//
//   { id, name, wall: "back"|"left"|"right"|"front", kind: "window"|"door"|"recess"|"buildout",
//     a: [from, to], y: [bottom, top], depth,          // depth: into the wall (window, door, recess) or out of it (build-out)
//     sill: { out, t, over },                          // window: sill board on the bottom of the opening, sticking `out` into the room
//     glass,                                           // window: how far back the glass sits (default halfway)
//     c, note, guess }                                 // c: plaster | osb | brick | wood; guess: true marks unmeasured sizes
//
// Along the wall: the back and front walls measure from the left wall (x), the left and right walls from the back wall (z).

export const KINDS = { window: "Window", door: "Door", recess: "Recess (wall further back)", buildout: "Build-out (wall further forward)" };
export const WALLS = ["back", "left", "right", "front"];
export const SURFACES = ["plaster", "osb", "brick", "wood"];

export const ceilingAt = (R, x, z) =>
  R.slope === "x" ? R.h + (R.h1 - R.h) * Math.min(1, Math.max(0, x / R.w))
  : R.slope === "z" ? R.h + (R.h1 - R.h) * Math.min(1, Math.max(0, z / R.d)) : R.h;

// a point on a wall: a along it, y up, off = distance out from the wall face into the room (negative: into the wall)
export function wallPoint(R, wall, a, y, off) {
  if (wall === "back") return [a, y, off];
  if (wall === "front") return [a, y, R.d - off];
  if (wall === "left") return [off, y, a];
  return [R.w - off, y, a];
}
const INWARD = { back: [0, 0, 1], front: [0, 0, -1], left: [1, 0, 0], right: [-1, 0, 0] };
export const wallLength = (R, wall) => wall === "back" || wall === "front" ? R.w : R.d;
const topAt = (R, wall, a) => { const p = wallPoint(R, wall, a, 0, 0); return ceilingAt(R, p[0], p[2]); };

// the room box [x0,x1, y0,y1, z0,z1] a feature takes up (off0..off1 out from the wall)
function boxOn(R, wall, a, y, off0, off1) {
  const p = wallPoint(R, wall, a[0], y[0], off0), q = wallPoint(R, wall, a[1], y[1], off1);
  return [Math.min(p[0], q[0]), Math.max(p[0], q[0]), y[0], y[1], Math.min(p[2], q[2]), Math.max(p[2], q[2])];
}

const surf = R => Object.assign({ back: "plaster", left: "plaster", right: "plaster", front: "plaster" }, R.surface || {});
const featuresOf = R => (R.features || []).filter(f => WALLS.includes(f.wall) && KINDS[f.kind] && f.a?.length === 2 && f.y?.length === 2);
const through = f => f.kind === "window" || f.kind === "door";

// Everything to draw: faces are 4 corners with the side they show to (inward) and a surface c (or glass: true).
// boxes are the solid bits that stick into the room (build-outs, sills) and the spaces behind the wall face
// that things may stand in (recesses, openings): { name, box, solid, feature }.
export function roomShell(R) {
  const S = surf(R), faces = [], boxes = [], F = featuresOf(R);
  const face = (wall, name, c, pts, inward, extra) => faces.push(Object.assign({ name, c, quad: pts, inward, wall }, extra));
  WALLS.forEach(wall => {
    if (!R.walls?.[wall]) return;
    const L = wallLength(R, wall), P = (a, y, o = 0) => wallPoint(R, wall, a, y, o);
    // holes in the wall face: recesses, windows and doors (not build-outs: they stand in front)
    const holes = F.filter(f => f.wall === wall && f.kind !== "buildout")
      .map(f => [Math.max(0, Math.min(f.a[0], f.a[1])), Math.min(L, Math.max(f.a[0], f.a[1])), Math.max(0, f.y[0]), f.y[1]])
      .filter(h => h[1] > h[0] && h[3] > h[2]);
    // cut the face into vertical strips at every hole edge; in each strip, the solid runs between the holes
    const cuts = [...new Set([0, L, ...holes.flatMap(h => [h[0], h[1]])])].sort((p, q) => p - q);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a0 = cuts[i], a1 = cuts[i + 1], am = (a0 + a1) / 2;
      const hs = holes.filter(h => h[0] <= am && am <= h[1]).sort((p, q) => p[2] - q[2]);
      let y = 0;
      const run = (yb, yt0, yt1) => { if (Math.max(yt0, yt1) > yb + 0.01) face(wall, `${wall} wall`, S[wall], [P(a0, yb), P(a1, yb), P(a1, yt1), P(a0, yt0)], INWARD[wall], { main: true }); };
      hs.forEach(h => { if (h[2] > y) run(y, h[2], h[2]); y = Math.max(y, h[3]); });
      const t0 = topAt(R, wall, a0), t1 = topAt(R, wall, a1);
      if (Math.min(t0, t1) > y) run(y, t0, t1);
    }
  });
  F.forEach(f => {
    const { wall } = f, P = (a, y, o) => wallPoint(R, wall, a, y, o), n = INWARD[wall], neg = n.map(v => -v);
    const a0 = Math.min(...f.a), a1 = Math.max(...f.a), y0 = f.y[0], y1 = f.y[1], dep = Math.max(0, f.depth || 0);
    const c = f.c || (f.kind === "buildout" ? S[wall] : f.kind === "recess" ? S[wall] : "plaster");
    const name = f.name || KINDS[f.kind];
    // along-the-wall direction, to point the side faces inward
    const along = (s) => { const p = P(a0, 0, 0), q = P(a1, 0, 0); const d = [q[0] - p[0], 0, q[2] - p[2]].map(v => Math.sign(v) * s); return d; };
    if (f.kind === "buildout") {
      // a block standing out from the wall: its front, its two ends and its top (and its underside if it floats)
      face(wall, name, c, [P(a0, y0, dep), P(a1, y0, dep), P(a1, y1, dep), P(a0, y1, dep)], n);
      face(wall, name, c, [P(a0, y0, 0), P(a0, y0, dep), P(a0, y1, dep), P(a0, y1, 0)], along(-1));
      face(wall, name, c, [P(a1, y0, 0), P(a1, y0, dep), P(a1, y1, dep), P(a1, y1, 0)], along(1));
      face(wall, name, c, [P(a0, y1, 0), P(a1, y1, 0), P(a1, y1, dep), P(a0, y1, dep)], [0, 1, 0]);
      if (y0 > 0) face(wall, name, c, [P(a0, y0, 0), P(a1, y0, 0), P(a1, y0, dep), P(a0, y0, dep)], [0, -1, 0]);
      boxes.push({ name, box: boxOn(R, wall, [a0, a1], [y0, y1], 0, dep), solid: true, feature: f.id });
      return;
    }
    // recess, window, door: a hole in the wall `dep` deep. Its reveals face into the hole.
    face(wall, `${name} (side)`, c, [P(a0, y0, 0), P(a0, y0, -dep), P(a0, y1, -dep), P(a0, y1, 0)], along(1));
    face(wall, `${name} (side)`, c, [P(a1, y0, 0), P(a1, y0, -dep), P(a1, y1, -dep), P(a1, y1, 0)], along(-1));
    face(wall, `${name} (top)`, c, [P(a0, y1, 0), P(a1, y1, 0), P(a1, y1, -dep), P(a0, y1, -dep)], [0, -1, 0]);
    face(wall, y0 > 0 ? `${name} (bottom)` : "floor", y0 > 0 ? c : "floor", [P(a0, y0, 0), P(a1, y0, 0), P(a1, y0, -dep), P(a0, y0, -dep)], [0, 1, 0]);
    if (f.kind === "recess") face(wall, `${name} (back)`, f.back || c, [P(a0, y0, -dep), P(a1, y0, -dep), P(a1, y1, -dep), P(a0, y1, -dep)], n);
    if (f.kind === "window") {
      const g = -(f.glass ?? dep / 2);
      face(wall, `${name} (glass)`, "glass", [P(a0, y0, g), P(a1, y0, g), P(a1, y1, g), P(a0, y1, g)], n, { glass: true, both: true });
    }
    if (f.kind === "door" && !f.open) face(wall, `${name} (door)`, "wood", [P(a0, y0, -dep), P(a1, y0, -dep), P(a1, y1, -dep), P(a0, y1, -dep)], n);
    boxes.push({ name, box: boxOn(R, wall, [a0, a1], [y0, y1], -dep, 0), solid: false, feature: f.id });
    // the sill: a board on the bottom of the opening, from the back of the reveal to `out` into the room
    if (f.kind === "window" && f.sill) {
      const t = f.sill.t ?? 20, out = f.sill.out ?? 0, ov = f.sill.over ?? 0;
      const sa = [a0 - ov, a1 + ov], sb = boxOn(R, wall, sa, [y0 - t, y0], -dep, out);
      boxes.push({ name: `${name} sill`, box: sb, solid: true, feature: f.id, sill: true });
      faces.push(...boxFaces(sb, `${name} sill`, f.sill.c || "wood", wall));
    }
  });
  return { faces, boxes };
}

// the six faces of a box, each showing outward
export function boxFaces(b, name, c, wall) {
  const [x0, x1, y0, y1, z0, z1] = b, out = [];
  const q = (pts, inward) => out.push({ name, c, quad: pts, inward, wall });
  q([[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]], [0, 1, 0]);
  q([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0]);
  q([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1]);
  q([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], [0, 0, -1]);
  q([[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]], [1, 0, 0]);
  q([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0]);
  return out;
}

// Is box b (as [[x0,x1],[y0,y1],[z0,z1]]) inside the room? Any part past a wall must sit in a recess or an opening.
// Returns "" when fine, or what's wrong.
export function placeProblem(R, b, shell = roomShell(R)) {
  const tol = 0.5, room = [[0, R.w], [0, Infinity], [0, R.d]];
  if (b[1][0] < -tol) return "goes below the floor";
  const holes = shell.boxes.filter(x => !x.solid).map(x => x.box);
  for (const [a, side] of [[0, 0], [0, 1], [2, 0], [2, 1]]) {
    const out = side ? b[a][1] - room[a][1] : room[a][0] - b[a][0];
    if (out <= tol) continue;
    const slab = b.map(r => r.slice());
    if (side) slab[a][0] = room[a][1]; else slab[a][1] = room[a][0];
    const inHole = holes.some(h => [0, 1, 2].every(k => slab[k][0] >= h[2 * k] - tol && slab[k][1] <= h[2 * k + 1] + tol));
    if (!inHole) return "sticks out through a wall";
  }
  return "";
}

export const featureLabel = f => `${f.name || KINDS[f.kind]}: ${Math.abs(f.a[1] - f.a[0])} × ${f.y[1] - f.y[0]}, ${f.kind === "buildout" ? "sticks out" : "goes in"} ${f.depth || 0}${f.guess ? " (guess)" : ""}`;
