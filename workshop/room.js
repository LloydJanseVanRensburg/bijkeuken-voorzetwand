// The room as plain geometry, shared by the Workshop, the 3D build page and the tests (no three.js here).
//
// The floor plan is a list of corners in order, room coordinates in mm (x along the back wall, z out from it):
//   room.plan = [{ x, z, name, c, hide }, …]      wall i runs from corner i to corner i + 1 (the last back to the first)
// Each corner carries the wall that starts at it: its name, its finish c (plaster | osb | brick | wood) and hide
// (draw no wall there, like the open side of a room you look into). Walls may meet at any angle.
// room.w and room.d are kept as the plan's far corner (max x, max z), and the plan never goes below 0.
//
// room.features are things in or on a wall: windows, doors, recesses (a wall further back) and build-outs
// (a wall further forward). Each sits on one wall, measured along it from the wall's first corner (`a`):
//   { id, name, wall: <wall index>, kind: "window"|"door"|"recess"|"buildout",
//     a: [from, to], y: [bottom, top], depth,          // depth: into the wall (window, door, recess) or out of it (build-out)
//     sill: { out, t, over }, glass, open, back, c, note, guess }

export const KINDS = { window: "Window", door: "Door", recess: "Recess (wall further back)", buildout: "Build-out (wall further forward)" };
export const SURFACES = ["plaster", "osb", "brick", "wood"];
const TOL = 0.5;

// ---------------- the plan ----------------
export const rectPlan = (w, d) => [{ x: 0, z: 0, name: "back wall" }, { x: w, z: 0, name: "right wall" }, { x: w, z: d, name: "front wall", hide: true }, { x: 0, z: d, name: "left wall" }];

// Rooms saved before floor plans (w × d with walls: { back, left, right, front }) become a plan, and their
// features move to wall numbers, measured from each wall's first corner. Safe to call on any room, any time.
export function normalizeRoom(R) {
  if (!Array.isArray(R.plan) || R.plan.length < 3) {
    const W = Object.assign({ back: true, left: true, right: true, front: false }, R.walls || {}), S = R.surface || {};
    const keys = ["back", "right", "front", "left"];
    R.plan = rectPlan(R.w || 3000, R.d || 2500).map((p, i) => Object.assign(p, { hide: !W[keys[i]] }, S[keys[i]] && S[keys[i]] !== "plaster" ? { c: S[keys[i]] } : {}));
    R.plan.forEach(p => { if (!p.hide) delete p.hide; });
    const flip = { front: R.w, left: R.d };
    (R.features || []).forEach(f => {
      if (typeof f.wall !== "string") return;
      const k = f.wall; f.wall = keys.indexOf(k);
      if (flip[k] != null) f.a = [flip[k] - Math.max(...f.a), flip[k] - Math.min(...f.a)];   // these two now run the other way
    });
  }
  delete R.walls; delete R.surface;
  const xs = R.plan.map(p => p.x), zs = R.plan.map(p => p.z);
  R.w = Math.max(...xs); R.d = Math.max(...zs);
  if (!SLOPES[R.slope] || R.slope === "none") { R.slope = "none"; R.h1 = R.h; }
  R.features = (R.features || []).filter(f => Number.isInteger(f.wall) && f.wall >= 0 && f.wall < R.plan.length);
  return R;
}

// Ceilings: flat ("none"); sloping ("x", "z") from h at the room's left or back edge to h1 at the other edge; or a
// pitched roof ("roof-x", "roof-z") that is h under the ridge, halfway across, and h1 at both edges. "roof-z" has
// the ridge running left to right and the roof coming down at the back and the front, as on most Dutch houses.
export const SLOPES = { none: "flat", x: "slopes left → right", z: "slopes back → front", "roof-z": "pitched roof, low at the back and front", "roof-x": "pitched roof, low at the left and right" };
function slopeSpan(R) {
  const k = R.slope?.slice(-1); if (k !== "x" && k !== "z" || !SLOPES[R.slope] || R.slope === "none") return null;
  const vs = R.plan ? R.plan.map(p => p[k]) : [0, k === "x" ? R.w : R.d];
  return { k, lo: Math.min(...vs), hi: Math.max(...vs), roof: R.slope.startsWith("roof") };
}
// A pitched roof's ridge is halfway across unless the room says where (`ridge`, a plan x or z): then h1 is the height
// at the edge furthest from it and the nearer edge is higher, at the same pitch, as in a room that's off to one side
// of the roof. A dormer (`dormer: { h, side: "lo" | "hi" }`) lifts the ceiling on one side of the ridge (the back
// "lo" or the front "hi" for roof-z) to at least h: a flat ceiling out to the dormer's front wall.
function roofOf(R) {
  const S = slopeSpan(R); if (!S?.roof) return null;
  const at = Number.isFinite(R.ridge) ? R.ridge : (S.lo + S.hi) / 2;
  return Object.assign(S, { at, half: Math.max(at - S.lo, S.hi - at) || 1 });
}
// the ceiling height over plan point (x, z), from the room's own floor
export function ceilingAt(R, x, z) {
  const S = slopeSpan(R); if (!S) return R.h;
  const v = S.k === "x" ? x : z;
  if (!S.roof) return R.h + (R.h1 - R.h) * Math.min(1, Math.max(0, (v - S.lo) / (S.hi - S.lo || 1)));
  const F = roofOf(R), y = R.h + (R.h1 - R.h) * Math.min(1, Math.abs(v - F.at) / F.half), dm = R.dormer;
  return dm && (dm.side === "lo" ? v < F.at : v > F.at) ? Math.max(y, dm.h) : y;
}
// the lines the ceiling folds along (all running the same way): the ridge, and where a dormer's flat ceiling meets
// the roof. { k: "x" | "z", at: [positions] } or null
export function foldsOf(R) {
  const F = roofOf(R); if (!F) return null;
  const at = [F.at], dm = R.dormer;
  if (dm && R.h1 !== R.h) {
    const d = (dm.h - R.h) / (R.h1 - R.h) * F.half, v = dm.side === "lo" ? F.at - d : F.at + d;
    if (d > 0 && v > F.lo && v < F.hi) at.push(v);
  }
  return { k: F.k, at: at.sort((a, b) => a - b) };
}
// the ceiling as flat pieces (corners [x, y, z]): one piece, or one per band between the folds
export function ceilingPolys(R, base = 0) {
  const P = planPoints(R), fo = foldsOf(R), lift = p => [p[0], base + ceilingAt(R, p[0], p[1]), p[1]];
  if (!fo) return [P.map(lift)];
  const i = fo.k === "x" ? 0 : 1;
  const cut = (Q, at, keep) => {      // the part of polygon Q on one side of the line at (a half-plane cut)
    const out = [];
    Q.forEach((a, j) => {
      const b = Q[(j + 1) % Q.length], ina = keep(a[i]), inb = keep(b[i]);
      if (ina) out.push(a);
      if (ina !== inb) { const t = (at - a[i]) / (b[i] - a[i]); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
    });
    return out;
  };
  const edges = [-Infinity, ...fo.at, Infinity], out = [];
  for (let k = 0; k + 1 < edges.length; k++) {
    let Q = P;
    if (edges[k] > -Infinity) Q = cut(Q, edges[k], v => v >= edges[k]);
    if (edges[k + 1] < Infinity) Q = cut(Q, edges[k + 1], v => v <= edges[k + 1]);
    if (Q.length >= 3) out.push(Q.map(lift));
  }
  return out;
}
// floor area in m²
export const areaOf = R => Math.abs(area2(planPoints(R))) / 2e6;

const area2 = P => P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
export const planPoints = R => R.plan.map(p => [p.x, p.z]);

// every wall: its corners, length, direction u along it and n into the room (all in plan coordinates [x, z])
export function wallsOf(R) {
  const P = planPoints(R), sgn = area2(P) >= 0 ? 1 : -1;
  return R.plan.map((c, i) => {
    const p0 = P[i], p1 = P[(i + 1) % P.length], dx = p1[0] - p0[0], dz = p1[1] - p0[1], len = Math.hypot(dx, dz) || 1;
    const u = [dx / len, dz / len];
    return { i, p0, p1, len: Math.hypot(dx, dz), u, n: [-u[1] * sgn, u[0] * sgn], name: c.name || `wall ${i + 1}`, c: c.c || "plaster", hide: !!c.hide };
  });
}
export const wallName = (R, i) => R.plan[i]?.name || `wall ${i + 1}`;
// the direction a wall runs, in degrees: 0 along +x (→), 90 along +z (out from the back wall, ↓ on the plan)
export const wallAngle = w => ((Math.atan2(w.u[1], w.u[0]) * 180 / Math.PI) + 360) % 360;

// a point on wall `w` (from wallsOf): a along it, y up, off out from its face into the room (negative: into the wall)
export const onWall = (w, a, y, off = 0) => [w.p0[0] + w.u[0] * a + w.n[0] * off, y, w.p0[1] + w.u[1] * a + w.n[1] * off];
export const wallPoint = (R, i, a, y, off = 0) => onWall(wallsOf(R)[i], a, y, off);

// ---------------- editing the plan (each returns nothing; it changes R) ----------------
// A wall's length or direction. This stretches the room like a pro tool does: the wall's end corner, and every
// other corner beyond it (measured along the wall), move by the same amount, so walls square to this one keep
// their length and direction. The wall's first corner stays put.
export function setWall(R, i, { len, angle }) {
  const W = wallsOf(R)[i]; if (!W) return;
  const L = len ?? W.len, A = (angle ?? wallAngle(W)) * Math.PI / 180;
  const end = [W.p0[0] + Math.cos(A) * L, W.p0[1] + Math.sin(A) * L], dx = end[0] - W.p1[0], dz = end[1] - W.p1[1];
  R.plan.forEach((c, k) => {
    if (k === i || (c.x - W.p1[0]) * W.u[0] + (c.z - W.p1[1]) * W.u[1] < -0.5) return;
    c.x = rnd(c.x + dx); c.z = rnd(c.z + dz);
  });
}
const rnd = v => Math.round(v * 10) / 10;
// put a corner in wall i, `at` along it (the middle if not given), to make a step, an alcove or a bay
export function splitWall(R, i, at) {
  const W = wallsOf(R)[i], half = at > 0 && at < W.len ? at : W.len / 2;
  const mid = { x: rnd(W.p0[0] + W.u[0] * half), z: rnd(W.p0[1] + W.u[1] * half), name: `${W.name} (2)` };
  if (R.plan[i].c) mid.c = R.plan[i].c;
  if (R.plan[i].hide) mid.hide = true;
  R.plan.splice(i + 1, 0, mid);
  (R.features || []).forEach(f => {
    if (f.wall > i) f.wall++;
    else if (f.wall === i && Math.min(...f.a) >= half) { f.wall = i + 1; f.a = f.a.map(v => rnd(v - half)); }
  });
}
// take corner k out: the walls either side become one, and their features stay where they are in the room
export function removeCorner(R, k) {
  if (R.plan.length <= 3) return;
  const n = R.plan.length, before = wallsOf(R), prev = (k - 1 + n) % n;
  const world = (f, wi) => f.a.map(a => onWall(before[wi], a, 0));
  const moved = (R.features || []).map(f => ({ f, pts: f.wall === k || f.wall === prev ? world(f, f.wall) : null }));
  R.plan.splice(k, 1);
  const after = wallsOf(R), merged = (prev > k ? prev - 1 : prev);
  moved.forEach(({ f, pts }) => {
    if (pts) {
      const W = after[merged];
      f.wall = merged;
      f.a = pts.map(p => rnd((p[0] - W.p0[0]) * W.u[0] + (p[2] - W.p0[1]) * W.u[1])).sort((a, b) => a - b);
    } else if (f.wall > k) f.wall--;
  });
}
// keep the plan at x, z ≥ 0 with its corner nearest the origin on 0: returns the shift [dx, dz] (move the items by it too)
export function settlePlan(R) {
  const dx = -Math.min(...R.plan.map(p => p.x)), dz = -Math.min(...R.plan.map(p => p.z));
  if (dx || dz) R.plan.forEach(p => { p.x = rnd(p.x + dx); p.z = rnd(p.z + dz); });
  normalizeRoom(R);
  return [dx, dz];
}

// Room shapes to start from, sized to the room you have now (w × d): change the lengths after.
export const PRESETS = {
  rectangle: { label: "Rectangle", plan: (w, d) => rectPlan(w, d) },
  L: { label: "L-shape", plan: (w, d) => [{ x: 0, z: 0, name: "back wall" }, { x: w, z: 0, name: "right wall" }, { x: w, z: rnd(d * 0.55), name: "step" },
    { x: rnd(w * 0.55), z: rnd(d * 0.55), name: "inner wall" }, { x: rnd(w * 0.55), z: d, name: "front wall", hide: true }, { x: 0, z: d, name: "left wall" }] },
  alcove: { label: "Alcove in the back wall", plan: (w, d) => [{ x: 0, z: 400, name: "back wall (left)" }, { x: rnd(w * 0.3), z: 400, name: "alcove side" }, { x: rnd(w * 0.3), z: 0, name: "alcove back" },
    { x: rnd(w * 0.7), z: 0, name: "alcove side" }, { x: rnd(w * 0.7), z: 400, name: "back wall (right)" }, { x: w, z: 400, name: "right wall" }, { x: w, z: d, name: "front wall", hide: true }, { x: 0, z: d, name: "left wall" }] },
  corner: { label: "Cut corner (45°)", plan: (w, d) => [{ x: 0, z: 0, name: "back wall" }, { x: rnd(w - 600), z: 0, name: "angled wall" }, { x: w, z: 600, name: "right wall" },
    { x: w, z: d, name: "front wall", hide: true }, { x: 0, z: d, name: "left wall" }] }
};

// ---------------- 2D helpers ----------------
function inPoly(P, x, z) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i], [xj, zj] = P[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}
// the part of segment a→b inside the open rectangle [x0,x1]×[z0,z1], as [t0, t1] along it, or null
function clip(a, b, r) {
  let t0 = 0, t1 = 1;
  const d = [b[0] - a[0], b[1] - a[1]];
  for (const [p, q] of [[-d[0], a[0] - r[0]], [d[0], r[1] - a[0]], [-d[1], a[1] - r[2]], [d[1], r[3] - a[1]]]) {
    if (Math.abs(p) < 1e-12) { if (q <= 0) return null; continue; }
    const t = q / p;
    if (p < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t;
    if (t0 >= t1) return null;
  }
  return [t0, t1];
}
function segHit(a, b, c, d) {      // where a→b crosses c→d, as t along a→b (or null)
  const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0];
  if (Math.abs(den) < 1e-12) return null;
  const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den;
  return t > 0 && t < 1 && u >= 0 && u <= 1 ? t : null;
}
// Does the union of polygons cover the rectangle r = [x0, x1, z0, z1]? Exact for polygons: the corners must be
// covered, and every polygon edge that runs through the rectangle must have covered ground on both sides.
export function covers(polys, r) {
  const ins = (x, z) => polys.some(P => inPoly(P, x, z));
  if (![[r[0], r[2]], [r[1], r[2]], [r[1], r[3]], [r[0], r[3]]].every(([x, z]) => ins(x, z))) return false;
  const segs = polys.flatMap(P => P.map((p, i) => [p, P[(i + 1) % P.length]]));
  for (const [a, b] of segs) {
    const c = clip(a, b, r); if (!c) continue;
    const ts = [c[0], c[1], ...segs.map(([p, q]) => segHit(a, b, p, q)).filter(t => t != null && t > c[0] && t < c[1])].sort((x, y) => x - y);
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / L * 0.01, (b[0] - a[0]) / L * 0.01];
    for (let i = 0; i + 1 < ts.length; i++) {
      if (ts[i + 1] - ts[i] < 1e-9) continue;
      const t = (ts[i] + ts[i + 1]) / 2, m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      if (!ins(m[0] + n[0], m[1] + n[1]) || !ins(m[0] - n[0], m[1] - n[1])) return false;
    }
  }
  return true;
}
// does convex polygon Q overlap rectangle r (open sets: touching is fine)?
function overlapsRect(Q, r) {
  const R = [[r[0], r[2]], [r[1], r[2]], [r[1], r[3]], [r[0], r[3]]];
  const axes = [[1, 0], [0, 1], ...Q.map((p, i) => { const q = Q[(i + 1) % Q.length]; return [-(q[1] - p[1]), q[0] - p[0]]; })];
  return axes.every(ax => {
    const pr = P => P.map(p => p[0] * ax[0] + p[1] * ax[1]), a = pr(Q), b = pr(R), L = Math.hypot(...ax) || 1;
    return Math.min(Math.max(...a), Math.max(...b)) - Math.max(Math.min(...a), Math.min(...b)) > 1e-6 * L;
  });
}

// ---------------- the shell: what to draw, and what's solid ----------------
// faces: 4 corners each, the side they show to (inward), a finish c (or glass: true), and the wall they belong to.
// spaces: prisms { name, foot: 4 plan points, y: [y0, y1], box (its bounding box), solid, feature }:
// solid ones stick into the room (build-outs, sills); the others are room behind a wall face (recesses, openings).
export function roomShell(R, base = 0) {
  const W = wallsOf(R), faces = [], spaces = [];
  const face = (wall, name, c, pts, inward, extra) => faces.push(Object.assign({ name, c, quad: pts, inward, wall }, extra));
  const F = (R.features || []).filter(f => W[f.wall] && KINDS[f.kind] && f.a?.length === 2 && f.y?.length === 2);
  const space = (name, w, a0, a1, y, off0, off1, extra) => {
    const foot = [[a0, off0], [a1, off0], [a1, off1], [a0, off1]].map(([a, o]) => { const p = onWall(w, a, 0, o); return [p[0], p[2]]; });
    const xs = foot.map(p => p[0]), zs = foot.map(p => p[1]);
    spaces.push(Object.assign({ name, foot, y, box: [Math.min(...xs), Math.max(...xs), y[0], y[1], Math.min(...zs), Math.max(...zs)] }, extra));
    return foot;
  };
  const up = [0, 1, 0], down = [0, -1, 0], v3 = v => [v[0], 0, v[1]], neg = v => [-v[0], 0, -v[1]];
  W.forEach(w => {
    if (w.hide) return;
    const P = (a, y) => onWall(w, a, y);
    // holes in the wall face: recesses, windows and doors (not build-outs: they stand in front)
    const holes = F.filter(f => f.wall === w.i && f.kind !== "buildout")
      .map(f => [Math.max(0, Math.min(...f.a)), Math.min(w.len, Math.max(...f.a)), Math.max(0, f.y[0]), f.y[1]])
      .filter(h => h[1] > h[0] && h[3] > h[2]);
    // cut the face into vertical strips at every hole edge; in each strip, the solid runs between the holes
    const cuts = [...new Set([0, w.len, ...holes.flatMap(h => [h[0], h[1]]), ...foldCuts(R, w)])].sort((p, q) => p - q);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const a0 = cuts[i], a1 = cuts[i + 1], am = (a0 + a1) / 2;
      const hs = holes.filter(h => h[0] <= am && am <= h[1]).sort((p, q) => p[2] - q[2]);
      let y = 0;
      const run = (yb, yt0, yt1) => { if (Math.max(yt0, yt1) > yb + 0.01) face(w.i, w.name, w.c, [P(a0, yb), P(a1, yb), P(a1, yt1), P(a0, yt0)], v3(w.n), { main: true }); };
      hs.forEach(h => { if (h[2] > y) run(y, h[2], h[2]); y = Math.max(y, h[3]); });
      const top = a => { const p = P(a, 0); return ceilingAt(R, p[0], p[2]); };
      if (Math.min(top(a0), top(a1)) > y) run(y, top(a0), top(a1));
    }
  });
  F.forEach(f => {
    const w = W[f.wall], P = (a, y, o) => onWall(w, a, y, o), n = v3(w.n);
    const a0 = Math.min(...f.a), a1 = Math.max(...f.a), y0 = f.y[0], y1 = f.y[1], dep = Math.max(0, f.depth || 0);
    const c = f.c || (f.kind === "window" || f.kind === "door" ? "plaster" : w.c);
    const name = f.name || KINDS[f.kind], fwd = v3(w.u), back = neg(w.u);
    if (f.kind === "buildout") {
      // a block standing out from the wall: its front, its two ends and its top (and its underside if it floats)
      face(w.i, name, c, [P(a0, y0, dep), P(a1, y0, dep), P(a1, y1, dep), P(a0, y1, dep)], n);
      face(w.i, name, c, [P(a0, y0, 0), P(a0, y0, dep), P(a0, y1, dep), P(a0, y1, 0)], back);
      face(w.i, name, c, [P(a1, y0, 0), P(a1, y0, dep), P(a1, y1, dep), P(a1, y1, 0)], fwd);
      face(w.i, name, c, [P(a0, y1, 0), P(a1, y1, 0), P(a1, y1, dep), P(a0, y1, dep)], up);
      if (y0 > 0) face(w.i, name, c, [P(a0, y0, 0), P(a1, y0, 0), P(a1, y0, dep), P(a0, y0, dep)], down);
      space(name, w, a0, a1, [y0, y1], 0, dep, { solid: true, feature: f.id });
      return;
    }
    // recess, window, door: a hole in the wall `dep` deep. Its reveals face into the hole.
    face(w.i, `${name} (side)`, c, [P(a0, y0, 0), P(a0, y0, -dep), P(a0, y1, -dep), P(a0, y1, 0)], fwd);
    face(w.i, `${name} (side)`, c, [P(a1, y0, 0), P(a1, y0, -dep), P(a1, y1, -dep), P(a1, y1, 0)], back);
    face(w.i, `${name} (top)`, c, [P(a0, y1, 0), P(a1, y1, 0), P(a1, y1, -dep), P(a0, y1, -dep)], down);
    face(w.i, y0 > 0 ? `${name} (bottom)` : "floor", y0 > 0 ? c : "floor", [P(a0, y0, 0), P(a1, y0, 0), P(a1, y0, -dep), P(a0, y0, -dep)], up);
    if (f.kind === "recess") face(w.i, `${name} (back)`, f.back || c, [P(a0, y0, -dep), P(a1, y0, -dep), P(a1, y1, -dep), P(a0, y1, -dep)], n);
    if (f.kind === "window") { const g = -(f.glass ?? dep / 2); face(w.i, `${name} (glass)`, "glass", [P(a0, y0, g), P(a1, y0, g), P(a1, y1, g), P(a0, y1, g)], n, { glass: true }); }
    if (f.kind === "door" && !f.open) face(w.i, `${name} (door)`, "wood", [P(a0, y0, -dep), P(a1, y0, -dep), P(a1, y1, -dep), P(a0, y1, -dep)], n);
    space(name, w, a0, a1, [y0, y1], -dep, 0, { solid: false, feature: f.id });
    // the sill: a board on the bottom of the opening, from the back of the reveal to `out` into the room
    if (f.kind === "window" && f.sill) {
      const t = f.sill.t ?? 20, out = f.sill.out ?? 0, ov = f.sill.over ?? 0, sname = `${name} sill`;
      const foot = space(sname, w, a0 - ov, a1 + ov, [y0 - t, y0], -dep, out, { solid: true, feature: f.id, sill: true });
      faces.push(...prismFaces(foot, y0 - t, y0, sname, f.sill.c || "wood", w.i));
    }
  });
  if (base) {         // a room on an upper level: everything moves up to that level's floor
    faces.forEach(f => { f.quad = f.quad.map(q => [q[0], q[1] + base, q[2]]); });
    spaces.forEach(s => { s.y = [s.y[0] + base, s.y[1] + base]; s.box[2] += base; s.box[3] += base; });
  }
  return { faces, spaces, walls: W };
}

// where along wall w the ceiling folds (so its top edge is cut there and stays straight in each piece)
export function foldCuts(R, w, lo = 0, hi = w.len) {
  const fo = foldsOf(R); if (!fo) return [];
  const i = fo.k === "x" ? 0 : 1; if (Math.abs(w.u[i]) < 1e-9) return [];
  return fo.at.map(v => (v - w.p0[i]) / w.u[i]).filter(a => a > lo && a < hi);
}

// ---------------- door swings ----------------
// A door's leaf swings into the room ("in") or out of it ("out"), hinged at the start or the end of its opening (as
// measured along the wall): swing "in-start" (the default), "in-end", "out-start", "out-end", or "none" (sliding).
export const SWINGS = { "in-start": "into the room, hinged at its start", "in-end": "into the room, hinged at its end", "out-start": "out of the room, hinged at its start", "out-end": "out of the room, hinged at its end", "in-both": "two leaves (French doors), into the room", "out-both": "two leaves (French doors), out of the room", none: "sliding, or not shown" };
// for drawing on a plan: per door, the hinge, the leaf's open end and the closed end (plan points), and the radius.
// An SVG path for it: `M hinge L leaf A r r 0 0 sweep shut`.
export function doorSwings(R) {
  const W = wallsOf(R);
  return (R.features || []).filter(f => f.kind === "door" && !f.open && W[f.wall] && (f.swing || "in-start") !== "none").flatMap(f => {
    const [sw, end] = (f.swing || "in-start").split("-"), a0 = Math.min(...f.a), a1 = Math.max(...f.a), m = (a0 + a1) / 2;
    return end === "both" ? [leafOf(W, f, sw, "start", a0, m), leafOf(W, f, sw, "end", m, a1)] : [leafOf(W, f, sw, end, a0, a1)];
  });
}
function leafOf(W, f, sw, end, a0, a1) {
    const w = W[f.wall], r = a1 - a0;
    const ha = end === "end" ? a1 : a0, oa = end === "end" ? a0 : a1, dir = sw === "out" ? -1 : 1, off = sw === "out" ? -(f.depth || 0) : 0;
    const P = (a, o) => { const q = onWall(w, a, 0, o); return [q[0], q[2]]; };
    const hinge = P(ha, off), leaf = P(ha, off + dir * r), shut = P(oa, off);
    const cross = (leaf[0] - hinge[0]) * (shut[1] - hinge[1]) - (leaf[1] - hinge[1]) * (shut[0] - hinge[0]);
    return { id: f.id, name: f.name, hinge, leaf, shut, r, sweep: cross > 0 ? 1 : 0 };
}
export const swingPath = s => `M${s.hinge[0]} ${s.hinge[1]}L${s.leaf[0]} ${s.leaf[1]}A${s.r} ${s.r} 0 0 ${s.sweep} ${s.shut[0]} ${s.shut[1]}`;

// ---------------- thick walls ----------------
// A room's walls are drawn as its inside faces. For a house, each wall also gets a thickness t (behind its face):
// its outside face, the reveals of its windows and doors right through, and a cap on top (and underneath, when it
// hangs down past the floor by `below`, the floor slab of an upper level). Corners are mitred, so two thick walls
// meet cleanly. t: one number per wall (0 = no thickness).
export function wallSolids(R, t, base = 0, below = 0) {
  const W = wallsOf(R), out = [], n = W.length;
  const face = (w, name, c, quad, inward) => out.push({ name, c, quad: quad.map(q => [q[0], q[1] + base, q[2]]), inward, wall: w.i, solid: true });
  const F = (R.features || []).filter(f => (f.kind === "window" || f.kind === "door") && f.a?.length === 2 && f.y?.length === 2);
  const T = i => (W[i].hide ? 0 : t[i] || 0);
  // the outside corner between wall i-1 and wall i: where their outside lines meet (or straight back if they run on)
  const corner = i => {
    const a = W[(i - 1 + n) % n], b = W[i], ta = T(a.i), tb = T(b.i);
    const pa = [a.p1[0] - a.n[0] * ta, a.p1[1] - a.n[1] * ta], pb = [b.p0[0] - b.n[0] * tb, b.p0[1] - b.n[1] * tb];
    const den = a.u[0] * b.u[1] - a.u[1] * b.u[0];
    if (Math.abs(den) < 1e-6) return pb;
    const s = ((pb[0] - pa[0]) * b.u[1] - (pb[1] - pa[1]) * b.u[0]) / den;
    return [pa[0] + a.u[0] * s, pa[1] + a.u[1] * s];
  };
  const C = W.map((_, i) => corner(i));
  W.forEach(w => {
    const tw = T(w.i); if (!tw) return;
    const o0 = C[w.i], o1 = C[(w.i + 1) % n];
    // the outside line runs from b0 to b1, measured along the wall from its first corner like a
    const b0 = (o0[0] - w.p0[0]) * w.u[0] + (o0[1] - w.p0[1]) * w.u[1], b1 = (o1[0] - w.p0[0]) * w.u[0] + (o1[1] - w.p0[1]) * w.u[1];
    if (b1 - b0 < 1) return;
    const O = (a, y) => onWall(w, a, y, -tw), I = (a, y) => onWall(w, Math.min(w.len, Math.max(0, a)), y);
    const top = a => { const p = I(a, 0); return ceilingAt(R, p[0], p[2]); };
    const holes = F.filter(f => f.wall === w.i).map(f => [Math.max(b0, Math.min(...f.a)), Math.min(b1, Math.max(...f.a)), Math.max(0, f.y[0]), f.y[1], f]).filter(h => h[1] > h[0] && h[3] > h[2]);
    const cuts = [...new Set([b0, b1, 0, w.len, ...holes.flatMap(h => [h[0], h[1]]), ...foldCuts(R, w, b0, b1)])].filter(a => a >= b0 && a <= b1).sort((p, q) => p - q);
    const out3 = [-w.n[0], 0, -w.n[1]], up = [0, 1, 0], down = [0, -1, 0];
    for (let k = 0; k + 1 < cuts.length; k++) {
      const a0 = cuts[k], a1 = cuts[k + 1], am = (a0 + a1) / 2;
      // outside face: solid between the holes
      const hs = holes.filter(h => h[0] <= am && am <= h[1]).sort((p, q) => p[2] - q[2]);
      let y = -below;
      hs.forEach(h => { if (h[2] > y) face(w, w.name + " (outside)", "outside", [O(a0, y), O(a1, y), O(a1, h[2]), O(a0, h[2])], out3); y = Math.max(y, h[3]); });
      if (Math.min(top(a0), top(a1)) > y) face(w, w.name + " (outside)", "outside", [O(a0, y), O(a1, y), O(a1, top(a1)), O(a0, top(a0))], out3);
      // the cap on top (in the mitre at the ends, the inside edge is the corner itself) and underneath
      face(w, w.name + " (top)", "cut", [I(a0, top(a0)), O(a0, top(a0)), O(a1, top(a1)), I(a1, top(a1))], up);
      if (below > 0) face(w, w.name + " (underside)", "cut", [I(a0, -below), I(a1, -below), O(a1, -below), O(a0, -below)], down);
    }
    // reveals right through the wall for windows and doors, beyond the depth the room already draws
    holes.forEach(([a0, a1, y0, y1, f]) => {
      const d0 = Math.min(tw, Math.max(0, f.depth || 0)), P = (a, y, o) => onWall(w, a, y, -o);
      if (tw - d0 < 1) return;
      face(w, "reveal", "plaster", [P(a0, y0, d0), P(a0, y0, tw), P(a0, y1, tw), P(a0, y1, d0)], [w.u[0], 0, w.u[1]]);
      face(w, "reveal", "plaster", [P(a1, y0, d0), P(a1, y0, tw), P(a1, y1, tw), P(a1, y1, d0)], [-w.u[0], 0, -w.u[1]]);
      face(w, "reveal", "plaster", [P(a0, y1, d0), P(a1, y1, d0), P(a1, y1, tw), P(a0, y1, tw)], down);
      if (y0 > 0) face(w, "sill", "plaster", [P(a0, y0, d0), P(a1, y0, d0), P(a1, y0, tw), P(a0, y0, tw)], up);
    });
  });
  return out;
}

// the faces of an upright prism on a convex footprint, each showing outward
export function prismFaces(foot, y0, y1, name, c, wall) {
  const sgn = area2(foot) >= 0 ? 1 : -1, out = [];
  out.push({ name, c, wall, quad: foot.map(p => [p[0], y1, p[1]]), inward: [0, 1, 0] });
  out.push({ name, c, wall, quad: foot.map(p => [p[0], y0, p[1]]), inward: [0, -1, 0] });
  foot.forEach((p, i) => {
    const q = foot[(i + 1) % foot.length], L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
    out.push({ name, c, wall, quad: [[p[0], y0, p[1]], [q[0], y0, q[1]], [q[0], y1, q[1]], [p[0], y1, p[1]]], inward: [(q[1] - p[1]) / L * sgn, 0, -(q[0] - p[0]) / L * sgn] });
  });
  return out;
}

// ---------------- checks ----------------
// Is box b ([[x0,x1],[y0,y1],[z0,z1]]) inside the room? Any part past a wall must sit in a recess or an opening
// that's at least as tall as it. Returns "" when fine, or what's wrong.
export const placeProblem = (R, b, shell = roomShell(R)) => placeProblemIn([{ R, shell, base: 0 }], b);
// The same for several rooms side by side on one level ([{ R, shell, base }]): the box may run from one room into
// the next only where the floor carries on (rooms drawn touching, or a doorway between them).
export function placeProblemIn(rooms, b) {
  if (!rooms.length) return "isn't in any room";
  if (b[1][0] < Math.min(...rooms.map(e => e.base)) - TOL) return "goes below the floor";
  const r = [b[0][0] + TOL, b[0][1] - TOL, b[2][0] + TOL, b[2][1] - TOL];
  if (r[0] >= r[1] || r[2] >= r[3]) return "";
  const polys = rooms.flatMap(e => [planPoints(e.R), ...e.shell.spaces.filter(s => !s.solid && s.y[0] <= b[1][0] + TOL && s.y[1] >= b[1][1] - TOL).map(s => s.foot)]);
  return covers(polys, r) ? "" : "sticks out through a wall";
}
// the solid bits of the room (build-outs, sills) box b runs into
export function solidsHit(shell, b) {
  const r = [b[0][0] + TOL, b[0][1] - TOL, b[2][0] + TOL, b[2][1] - TOL];
  if (r[0] >= r[1] || r[2] >= r[3]) return [];
  return shell.spaces.filter(s => s.solid && b[1][0] < s.y[1] - TOL && s.y[0] < b[1][1] - TOL && overlapsRect(s.foot, r));
}
// how far from plan point p you can go in direction dir ([dx, dz]) before you hit a wall (Infinity if never)
export function reach(R, p, dir) {
  const P = planPoints(R); let best = Infinity;
  P.forEach((a, i) => {
    const b = P[(i + 1) % P.length], s = [b[0] - a[0], b[1] - a[1]], den = dir[0] * s[1] - dir[1] * s[0];
    if (Math.abs(den) < 1e-12) return;
    const t = ((a[0] - p[0]) * s[1] - (a[1] - p[1]) * s[0]) / den, u = ((a[0] - p[0]) * dir[1] - (a[1] - p[1]) * dir[0]) / den;
    if (t >= -TOL && u >= 0 && u <= 1) best = Math.min(best, Math.max(0, t));
  });
  return best;
}
// is plan point (x, z) on the floor of the room?
export const insidePlan = (R, x, z) => inPoly(planPoints(R), x, z);
// a good open spot in the room (the inside point furthest from any wall, found on a coarse grid), near `prefer` if given
export function openSpot(R, prefer) {
  const P = planPoints(R), xs = P.map(p => p[0]), zs = P.map(p => p[1]);
  const clear = (x, z) => Math.min(...P.map((a, i) => { const b = P[(i + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)); return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz); }));
  if (prefer && inPoly(P, prefer[0], prefer[1]) && clear(...prefer) > 250) return prefer;
  let best = [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...zs) + Math.max(...zs)) / 2], bd = -1;
  for (let i = 1; i < 24; i++) for (let j = 1; j < 24; j++) {
    const x = Math.min(...xs) + (Math.max(...xs) - Math.min(...xs)) * i / 24, z = Math.min(...zs) + (Math.max(...zs) - Math.min(...zs)) * j / 24;
    if (!inPoly(P, x, z)) continue;
    const c = clear(x, z) - (prefer ? Math.hypot(x - prefer[0], z - prefer[1]) * 0.25 : 0);
    if (c > bd) { bd = c; best = [x, z]; }
  }
  return best.map(v => Math.round(v));
}
