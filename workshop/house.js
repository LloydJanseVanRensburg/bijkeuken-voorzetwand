// A whole house: levels (floors) stacked up, each with any number of rooms.
//
//   D.levels = [{ id, name, y, h }]     y: the level's floor, measured from the ground floor's floor; h: ceiling height
//                                       for new rooms on it. No levels = one level, the ground floor, at 0.
//   D.room   = the first room (every design has one, and a build sits in it)
//   D.rooms  = [room, …] more rooms, each a room as in room.js plus { id, name, level }
//
// All rooms share one floor plan grid (x, z), so rooms on different levels line up, and every item is in house
// coordinates: x and z on that grid, y up from the ground floor. Leave a gap between two rooms for the wall between
// them (100 for a stud wall, 200+ for brick); a door in either room's wall makes the opening through it.
//
// Walls have a thickness in 3D: half the gap to the room on the other side, or the level's `outer` (outside walls,
// e.g. 300 for cavity brick) where there's none; a corner's `t` sets it for that wall. A room with `void: true` is an
// opening in the floor (a stairwell): no floor, no walls, but stairs may pass through it. A level may have a `roof`.
// A room with `outdoor: true` is a garden (or a yard, a terrace): open to the sky, its walls are fences (`h` their
// height, 40 thick), its floor is paving or `ground: "grass"`. It doesn't count as a room next door for the house's
// walls, and gets no floor slab or roof. A shed is an ordinary room on the ground floor: it gets a flat roof.
import { roomShell, normalizeRoom, ceilingAt, planPoints, placeProblemIn, insidePlan, rectPlan, wallsOf, onWall } from "./room.js";

const DEFAULT_LEVEL = { id: "g", name: "Ground floor", y: 0 };
export const NL_LEVELS = ["Ground floor", "First floor", "Second floor", "Third floor", "Fourth floor"];

export const levelsOf = D => (D.levels?.length ? D.levels.slice() : [DEFAULT_LEVEL]).sort((a, b) => a.y - b.y);
export const roomsOf = D => [D.room, ...(D.rooms || [])];
export const levelOf = (D, R) => { const L = levelsOf(D); return L.find(l => l.id === R.level) || L[0]; };
export const roomsOn = (D, levelId) => roomsOf(D).filter(R => levelOf(D, R).id === levelId);
export const roomName = (D, R) => R.name || (R === D.room ? "Main room" : "Room");
// the level something at height y stands on: the highest floor at or just below it
export function levelAt(D, y) {
  const L = levelsOf(D); let best = L[0];
  L.forEach(l => { if (l.y <= y + 0.5) best = l; });
  return best;
}

// a house (more than one room or level) gets thick walls, floors between levels and a roof
export const isHouse = D => !!(D.rooms?.length || D.levels?.length > 1);

// how thick each wall of room R is (one number per wall), see above
export function wallThickness(D, R) {
  const lv = levelOf(D, R), others = roomsOn(D, lv.id).filter(o => o !== R && !o.outdoor).map(wallsOf).flat();
  const outside = [];
  if (R.outdoor) return Object.assign(wallsOf(R).map(w => { outside[w.i] = false; const set = R.plan[w.i].t; return Number.isFinite(set) ? set : 40; }), { outside });
  const t = wallsOf(R).map(w => {
    outside[w.i] = false;
    const set = R.plan[w.i].t; if (Number.isFinite(set)) return set;
    let best = Infinity;
    others.forEach(o => {
      if (w.u[0] * o.u[0] + w.u[1] * o.u[1] > -0.999) return;                       // must run the other way, facing it
      const d = (o.p0[0] - w.p0[0]) * -w.n[0] + (o.p0[1] - w.p0[1]) * -w.n[1];      // how far behind this wall it is
      if (d < -0.5 || d > 600) return;
      const a = [(o.p0[0] - w.p0[0]) * w.u[0] + (o.p0[1] - w.p0[1]) * w.u[1], (o.p1[0] - w.p0[0]) * w.u[0] + (o.p1[1] - w.p0[1]) * w.u[1]];
      // they must overlap along it by a fair bit (not just a corner of a room next door)
      if (Math.min(w.len, Math.max(...a)) - Math.max(0, Math.min(...a)) < Math.min(500, w.len * 0.3)) return;
      best = Math.min(best, Math.max(0, d) / 2);
    });
    outside[w.i] = best === Infinity;
    return best < Infinity ? best : (lv.outer || 0);
  });
  return Object.assign(t, { outside });            // outside[i]: wall i is an outside wall (no room behind it)
}

// The roof over a level: { k: "z" | "x" (the way it slopes: "z" has the ridge running left to right), ridge (where,
// on the plan), h (the ceiling under the ridge, from the level's floor), pitch (degrees), t (thickness, 250),
// over (overhang at the eaves, 300), from / to (the outside walls it spans along the ridge; default: the level's
// rooms plus their outside walls), lo / hi (the outside walls it spans across), dormers: [{ side: "lo" | "hi", a: [from,
// to] along the ridge, front (on the plan: the outside of its front wall), h (its ceiling, from the level's floor) }] }
// Returns faces { quad, inward, c, name } in house coordinates.
export function roofFaces(D, lv) {
  const F = lv.roof; if (!F) return [];
  const k = F.k === "x" ? "x" : "z", o = k === "z" ? "x" : "z", base = lv.y, out = [];
  const tan = Math.tan((F.pitch || 40) * Math.PI / 180), th = (F.t ?? 250) / Math.cos(Math.atan(tan)), over = F.over ?? 300;
  const rooms = roomsOn(D, lv.id).filter(R => !R.outdoor), P = rooms.flatMap(R => R.plan), ow = lv.outer || 0;
  const span = key => [Math.min(...P.map(p => p[key])) - ow, Math.max(...P.map(p => p[key])) + ow];
  const [a0, a1] = F.from != null ? [F.from, F.to] : span(o), [l0, l1] = F.lo != null ? [F.lo, F.hi] : span(k);
  const r = F.ridge ?? (l0 + l1) / 2, top = v => base + F.h + th - tan * Math.abs(v - r), under = v => base + F.h - tan * Math.abs(v - r);
  // a point from (along the ridge, across it, y)
  const pt = (a, v, y) => k === "z" ? [a, y, v] : [v, y, a];
  const quad = (name, c, Q, inward) => out.push({ name, c, quad: Q, inward });
  const roofQuad = (aa0, aa1, v0, v1, side) => {
    const n = k === "z" ? [0, 1, side * tan] : [side * tan, 1, 0], L = Math.hypot(...n);
    quad("roof", "roof", [pt(aa0, v0, top(v0)), pt(aa1, v0, top(v0)), pt(aa1, v1, top(v1)), pt(aa0, v1, top(v1))], n.map(x => x / L));
  };
  [[-1, l0 - over, r], [1, r, l1 + over]].forEach(([side, v0, v1]) => {
    // side -1: the lo side (its surface faces towards lo), +1: the hi side
    const dms = (F.dormers || []).filter(d => (d.side === "lo" ? -1 : 1) === side).sort((p, q) => p.a[0] - q.a[0]);
    let a = a0;
    dms.forEach(d => {
      const [da0, da1] = [Math.max(a0, d.a[0]), Math.min(a1, d.a[1])];
      if (da0 > a) roofQuad(a, da0, v0, v1, -side);
      // where the dormer's flat roof meets the main roof: its ceiling height on the roof's underside
      const meet = r + side * (F.h - d.h) / tan, front = d.front, dt = d.h + (F.t ?? 250);
      const vEave = side < 0 ? v0 : v1, inner = side < 0 ? [front, meet] : [meet, front];
      // the roof below the dormer (eave side) and above it (ridge side)
      roofQuad(da0, da1, Math.min(vEave, front), Math.max(vEave, front), -side);
      roofQuad(da0, da1, side < 0 ? meet : r, side < 0 ? r : meet, -side);
      const s = side, fy = top(front);
      // its front wall, cheeks (each a quad folded to a triangle) and flat top
      quad("dormer", "outside", [pt(da0, front, fy - th), pt(da1, front, fy - th), pt(da1, front, base + dt), pt(da0, front, base + dt)], k === "z" ? [0, 0, s] : [s, 0, 0]);
      [[da0, -1], [da1, 1]].forEach(([ca, cs]) => quad("dormer side", "outside", [pt(ca, front, fy - th), pt(ca, meet, base + dt), pt(ca, meet, base + dt), pt(ca, front, base + dt)], k === "z" ? [cs, 0, 0] : [0, 0, cs]));
      quad("dormer roof", "roof", [pt(da0, inner[0], base + dt), pt(da1, inner[0], base + dt), pt(da1, inner[1], base + dt), pt(da0, inner[1], base + dt)], [0, 1, 0]);
      a = da1;
    });
    if (a < a1) roofQuad(a, a1, v0, v1, -side);
  });
  // the gable ends: brick up from the level's floor slab to the roof, at both ends of the ridge
  const yb = Math.min(base - 300, under(l0), under(l1));
  [[a0 - 1, -1], [a1 + 1, 1]].forEach(([ga, gs]) => {          // 1 mm proud of the walls, so they don't flicker
    const n = k === "z" ? [gs, 0, 0] : [0, 0, gs];
    quad("gable", "outside", [pt(ga, l0, yb), pt(ga, r, yb), pt(ga, r, top(r) - th), pt(ga, l0, under(l0))], n);
    quad("gable", "outside", [pt(ga, r, yb), pt(ga, l1, yb), pt(ga, l1, under(l1)), pt(ga, r, top(r) - th)], n);
  });
  return out;
}

// a room's outline out to the outside of its walls (mitred at the corners): [[x, z]…]
export function outlineOf(D, R, t = wallThickness(D, R)) {
  const W = wallsOf(R), n = W.length;
  return W.map((b, j) => {
    const a = W[(j - 1 + n) % n], ta = t[a.i], tb = t[b.i];
    const pa = [a.p1[0] - a.n[0] * ta, a.p1[1] - a.n[1] * ta], pb = [b.p0[0] - b.n[0] * tb, b.p0[1] - b.n[1] * tb];
    const den = a.u[0] * b.u[1] - a.u[1] * b.u[0];
    if (Math.abs(den) < 1e-6) return pb;
    const s2 = ((pb[0] - pa[0]) * b.u[1] - (pb[1] - pa[1]) * b.u[0]) / den;
    return [pa[0] + a.u[0] * s2, pa[1] + a.u[1] * s2];
  });
}

// The floor (and flat roof) slabs. Under each room on an upper level: its outline (out to the middle of its walls),
// from the highest ceiling below up to its floor; an opening in the floor (a void room) gets none, so the stairs
// come up through it. Under a level with a roof, one slab over the whole roof's footprint with the voids cut out
// (the attic's rooms stop at the knee walls, the floor runs on to the front and back). And a flat roof on rooms
// with nothing over them. Returns [{ poly: [[x, z]…], holes: [[[x, z]…]…], y0, y1, name, flat }].
export function slabsOf(D) {
  const L = levelsOf(D), out = [];
  const indoor = id => roomsOn(D, id).filter(R => !R.outdoor);
  const topOf = lv => Math.max(lv.y, ...indoor(lv.id).map(o => lv.y + Math.max(o.h, o.h1 ?? o.h)));
  L.forEach((lv, i) => {
    if (i === 0) return;
    const y0 = Math.min(lv.y - 50, Math.max(topOf(L[i - 1]), lv.y - 300));
    if (lv.roof) {
      const F = lv.roof, below = indoor(L[i - 1].id).flatMap(R => outlineOf(D, R));
      const sp = j => [Math.min(...below.map(p => p[j])), Math.max(...below.map(p => p[j]))];
      const [x0, x1] = F.k === "x" ? (F.lo != null ? [F.lo, F.hi] : sp(0)) : (F.from != null ? [F.from, F.to] : sp(0));
      const [z0, z1] = F.k === "x" ? (F.from != null ? [F.from, F.to] : sp(1)) : (F.lo != null ? [F.lo, F.hi] : sp(1));
      out.push({ name: `floor of ${lv.name}`, poly: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]], holes: roomsOn(D, lv.id).filter(R => R.void).map(planPoints), y0, y1: lv.y });
      return;
    }
    indoor(lv.id).filter(R => !R.void).forEach(R => out.push({ name: `floor of ${roomName(D, R)}`, poly: outlineOf(D, R), holes: [], y0, y1: lv.y }));
  });
  // flat roofs where nothing stands on top (and no pitched roof)
  roomsOf(D).forEach(R => {
    if (R.void || R.outdoor || R.slope?.startsWith("roof")) return;
    const lv = levelOf(D, R), above = L[L.indexOf(lv) + 1];
    const overlaps = o => planPoints(o).some(p => insidePlan(R, ...p)) || planPoints(R).some(p => insidePlan(o, ...p));
    if (lv.roof || above && indoor(above.id).some(overlaps)) return;
    const y = lv.y + Math.max(R.h, R.h1 ?? R.h);
    out.push({ name: `roof of ${roomName(D, R)}`, poly: outlineOf(D, R), holes: [], y0: y, y1: y + 250, flat: true });
  });
  return out;
}

// A door or window is drawn in one room's wall; the room on the other side of that wall needs the same hole in its
// own face. This is R with those holes added (open, no door leaf, no glass: the owner draws those), for drawing.
export function withOpenings(D, R) {
  if (R.outdoor) return R;
  const lv = levelOf(D, R), W = wallsOf(R), extra = [];
  roomsOn(D, lv.id).filter(o => o !== R).forEach(O => {
    const OW = wallsOf(O);
    (O.features || []).filter(f => (f.kind === "door" || f.kind === "window") && OW[f.wall] && f.a?.length === 2).forEach(f => {
      const o = OW[f.wall];
      W.forEach(w => {
        if (w.u[0] * o.u[0] + w.u[1] * o.u[1] > -0.999) return;                    // facing each other
        const d = (o.p0[0] - w.p0[0]) * -w.n[0] + (o.p0[1] - w.p0[1]) * -w.n[1];
        if (d < -0.5 || d > 600) return;                                           // close behind this wall
        const along = a => { const q = onWall(o, a, 0); return (q[0] - w.p0[0]) * w.u[0] + (q[2] - w.p0[1]) * w.u[1]; };
        const a0 = Math.max(0, Math.min(along(f.a[0]), along(f.a[1]))), a1 = Math.min(w.len, Math.max(along(f.a[0]), along(f.a[1])));
        if (a1 - a0 < 50) return;
        extra.push({ id: `${f.id}~${R.id || "r"}`, name: f.name || f.kind, kind: "door", open: true, borrowed: true, wall: w.i, a: [a0, a1], y: f.y.slice(), depth: 0 });
      });
    });
  });
  return extra.length ? Object.assign({}, R, { features: [...(R.features || []), ...extra] }) : R;
}

// every room with its level, its floor height and its shell (faces and spaces at the right height). R is the room;
// Ro the same with the holes of the doors and windows next door (draw with that)
export const houseShells = D => roomsOf(D).map(R => { const level = levelOf(D, R), Ro = withOpenings(D, R); return { R, Ro, level, base: level.y, shell: roomShell(Ro, level.y) }; });

// what's wrong with where box b ([[x0,x1],[y0,y1],[z0,z1]]) is, given the shells: "" when fine
export function placeInHouse(D, b, shells = houseShells(D)) {
  const lv = levelAt(D, b[1][0]);
  return placeProblemIn(shells.filter(e => e.level.id === lv.id), b);
}
// the ceiling over (x, z) on the level at height y (house coordinates), or Infinity where there's no room
export function ceilingOver(D, x, z, y, shells = houseShells(D)) {
  const lv = levelAt(D, y), e = shells.find(e => e.level.id === lv.id && insidePlan(e.R, x, z));
  return e && !e.R.outdoor ? e.base + ceilingAt(e.R, x, z) : Infinity;
}

// Keep the whole house at x, z ≥ 0 (every room moves together). Returns the shift [dx, dz]: move the items by it too.
export function settleHouse(D) {
  const P = roomsOf(D).flatMap(planPoints), dx = -Math.min(...P.map(p => p[0])), dz = -Math.min(...P.map(p => p[1]));
  if (dx || dz) roomsOf(D).forEach(R => R.plan.forEach(p => { p.x = Math.round((p.x + dx) * 10) / 10; p.z = Math.round((p.z + dz) * 10) / 10; }));
  roomsOf(D).forEach(normalizeRoom);
  return [dx, dz];
}

// a new level on top: its floor sits on the top level's highest ceiling plus a floor (default 300: joists and boards)
export function addLevel(D, { name, slab = 300, copyRooms = true } = {}) {
  const L = levelsOf(D), top = L[L.length - 1];
  const below = roomsOn(D, top.id), high = Math.max(...below.map(R => Math.max(R.h, R.h1 ?? R.h)));
  const lv = { id: uid(), name: name || NL_LEVELS[L.length] || `Level ${L.length + 1}`, y: top.y + high + slab, h: top.h || 2600 };
  if (!D.levels?.length) D.levels = [{ ...DEFAULT_LEVEL }];
  D.room.level = D.room.level || D.levels[0].id;
  D.levels.push(lv);
  // start from the rooms below (same walls, no windows or doors yet): most floors stack on the same outer walls
  if (copyRooms) below.forEach(R => addRoom(D, { name: `${roomName(D, R)} (above)`, level: lv.id, plan: R.plan.map(p => ({ ...p })), h: lv.h }));
  return lv;
}
export function addRoom(D, { name, level, plan, h, w = 3000, d = 3000 } = {}) {
  const lv = levelsOf(D).find(l => l.id === level) || levelsOf(D)[0];
  let p = plan;
  if (!p) {
    // a rectangle to the right of what's already on this level, a wall (100) away
    const xs = roomsOn(D, lv.id).flatMap(R => R.plan.map(c => c.x)), x0 = xs.length ? Math.max(...xs) + 100 : 0;
    p = rectPlan(w, d).map(c => ({ ...c, x: c.x + x0, hide: undefined }));
    p.forEach(c => delete c.hide);
  }
  const R = normalizeRoom({ id: uid(), name: name || "Room", level: lv.id, h: h || lv.h || 2600, slope: "none", plan: p, features: [] });
  D.rooms = [...(D.rooms || []), R];
  return R;
}
// take a room out (the first room can go too: the next one takes its place)
export function removeRoom(D, R) {
  if (R === D.room) { if (!D.rooms?.length) return false; D.room = D.rooms.shift(); }
  else D.rooms = (D.rooms || []).filter(x => x !== R);
  if (!D.rooms?.length) delete D.rooms;
  return true;
}
export function removeLevel(D, id) {
  const L = levelsOf(D); if (L.length < 2) return false;
  const keep = roomsOf(D).filter(R => levelOf(D, R).id !== id);
  if (!keep.length) return false;
  D.levels = D.levels.filter(l => l.id !== id);
  D.room = keep[0]; D.rooms = keep.slice(1);
  if (!D.rooms.length) delete D.rooms;
  return true;
}

// a three-storey Dutch terraced house to start from: about 5.4 m wide and 9 m deep, rooms are a guess to change
export function houseTemplate() {
  const T = (name, x0, z0, x1, z1) => ({ name, plan: rectPlan(x1 - x0, z1 - z0).map(c => ({ x: c.x + x0, z: c.z + z0, name: c.name })) });
  const lv = [{ id: "g", name: "Ground floor", y: 0, h: 2600, outer: 300 }, { id: "l1", name: "First floor", y: 2900, h: 2500, outer: 300 },
    { id: "l2", name: "Second floor (attic)", y: 5700, h: 2400, outer: 300, roof: { k: "z", h: 2700, pitch: 24, t: 250, over: 300 } }];
  const rooms = [
    ["g", T("Living room", 0, 0, 5400, 5200)], ["g", T("Kitchen", 0, 5300, 3300, 9000)], ["g", T("Hall", 3400, 5300, 5400, 9000)],
    ["l1", T("Bedroom 1", 0, 0, 5400, 4000)], ["l1", T("Bedroom 2", 0, 4100, 2900, 9000)], ["l1", T("Landing", 3000, 4100, 5400, 6500)], ["l1", T("Bathroom", 3000, 6600, 5400, 9000)],
    ["l2", T("Attic", 0, 0, 5400, 9000)]
  ].map(([level, r]) => normalizeRoom({ id: uid(), name: r.name, level, h: lv.find(l => l.id === level).h, slope: "none", plan: r.plan, features: [] }));
  // the attic sits under the roof: high under the ridge, down to the knee walls at the back and front
  Object.assign(rooms[7], { slope: "roof-z", h: 2700, h1: 700 });
  return { levels: lv, room: rooms[0], rooms: rooms.slice(1) };
}

const uid = () => Math.random().toString(36).slice(2, 9);
