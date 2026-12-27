// Hardware in a Workshop design: hinges, confirmat joints, shelf-pin rows, handles, single holes, brackets,
// legs, plinth clips, and any other fitting (caps, pins, grilles, temporary plates).
// A design keeps *rules* (D.hardware); this file turns them into exact holes and fittings, worked out
// from where the pieces are now, so moving or resizing a board moves its hardware with it.
//
// Everything comes out in room coordinates (mm): x along the back wall from the left wall, y up, z out.
// Fittings use the same item format as the 3D build page: box, cyl, hole, confirmat, pin, cap.
// Every hole and fitting has a `stage` (drill, plate, door, fit, legs): a rule's `steps: { stage: "<step id>" }`
// says which build step each stage happens in on the 3D page (`step` covers the rest).

import { sizeOf, boundsOf, r1 } from "./geom.js";

const AX = "xyz";
export { boundsOf };
const mid = r => (r[0] + r[1]) / 2;
const dirS = (a, s) => (s > 0 ? "+" : "-") + AX[a];
const pt = (a, v, rest) => { const p = rest.slice(); p[a] = v; return p; };
// a box from per-axis ranges
const B = r => [r[0][0], r[0][1], r[1][0], r[1][1], r[2][0], r[2][1]];
const rng = (a, b) => [Math.min(a, b), Math.max(a, b)];

// evenly spread n positions from a to b (n ≥ 2), or the middle for n = 1
const spread = (a, b, n) => n <= 1 ? [(a + b) / 2] : Array.from({ length: n }, (_, k) => Math.round((a + (b - a) * k / (n - 1)) * 10) / 10);

// how many hinges a door of this height needs (the usual chart, for 18 mm doors)
export const hingeCount = len => len <= 1000 ? 2 : len <= 1600 ? 3 : len <= 2200 ? 4 : 5;

// defaults per rule type; a rule only stores what differs
export const DEFAULTS = {
  hinge: { count: 0, ends: 100, cupIn: 22.5, plateBack: 37, plateD: 2.5, plateDepth: 10 },
  joint: { ends: 50, gap: 300, count: 0, len: 50 },
  pins: { face: "+", from: 0, count: 12, pitch: 32, rows: [37], d: 5, depth: 10 },
  handle: { edge: "right", in: 40, from: 0, c2c: 160 },
  hole: { off: [0, 0, 0], dir: "+z", d: 5, depth: 10 },
  bracket: { count: 2, ends: 100 },
  legs: {},
  clips: {},
  fitting: {}
};
export const withDefaults = r => ({ ...DEFAULTS[r.type], ...r });

// ---------------- the rules ----------------
// Each returns { holes: [{ on, at, dir, d, depth, what, rule }], fittings: [builder items], parts: { name: count }, problems: [] }
const empty = () => ({ holes: [], fittings: [], parts: {}, problems: [] });

function hinge(r, get) {
  const out = empty(), door = get(r.door), side = get(r.side);
  if (!door || !side) { out.problems.push("hinge: the door or the side board is missing"); return out; }
  const bd = boundsOf(door), bs = boundsOf(side), tD = door.axes[2], tS = side.axes[2];
  if (tD === tS) { out.problems.push(`hinge: ${door.name} and ${side.name} are parallel, so one can't hang on the other`); return out; }
  const u = 3 - tD - tS;                                   // the axis the hinges are spread along
  const s = mid(bs[tS]) < mid(bd[tS]) ? 1 : -1;            // +1: the side is on the door's low side along tS
  const edge = s > 0 ? bd[tS][0] : bd[tS][1];
  const cup = edge + s * r.cupIn;
  const back = mid(bs[tD]) < mid(bd[tD]) ? bd[tD][0] : bd[tD][1];   // the door face towards the cupboard
  const into = mid(bs[tD]) < mid(bd[tD]) ? 1 : -1;                 // from that face into the door
  const face = mid(bd[tS]) > mid(bs[tS]) ? bs[tS][1] : bs[tS][0];   // the side's face the plate sits on
  const fs = mid(bd[tS]) > mid(bs[tS]) ? 1 : -1;
  const front = into > 0 ? bs[tD][1] : bs[tD][0];                  // the side's edge by the door
  const plate = front - into * r.plateBack;
  const n = r.count || hingeCount(bd[u][1] - bd[u][0]);
  const ys = spread(bd[u][0] + r.ends, bd[u][1] - r.ends, n);
  ys.forEach(y => {
    const P = (vals) => { const p = [0, 0, 0]; Object.entries(vals).forEach(([a, v]) => { p[a] = v; }); return p; };
    out.holes.push({ on: door.id, at: P({ [tS]: cup, [u]: y, [tD]: back }), dir: dirS(tD, into), d: 35, depth: 13, what: "hinge cup", rule: r.id, stage: "door" });
    [-16, 16].forEach(dy => out.holes.push({ on: side.id, at: P({ [tS]: face, [u]: y + dy, [tD]: plate }), dir: dirS(tS, -fs), d: r.plateD, depth: r.plateDepth, what: "pilot for a hinge-plate screw", rule: r.id, stage: "plate" }));
    const R = (a, b, c) => { const q = []; q[tS] = a; q[u] = b; q[tD] = c; return B(q); };
    const pf = face + fs * 10;                                     // the plate's outer face
    out.fittings.push({ type: "cyl", on: door.id, at: P({ [tS]: cup, [u]: y, [tD]: back }), dir: dirS(tD, -into), r: 18, len: 2, c: "steel", tip: "hinge cup, Ø35", stage: "door" });
    out.fittings.push({ type: "box", on: side.id, b: R(rng(face, pf), [y - 7, y + 7], rng(plate - 24, plate + 24)), c: "steel", tip: "hinge mounting plate", stage: "plate" });
    out.fittings.push({ type: "box", on: door.id, b: R(rng(pf, pf + fs * 12), [y - 8, y + 8], rng(plate - 24, back - into * 10)), c: "steel", tip: "hinge arm", stage: "door" });
    out.fittings.push({ type: "box", on: door.id, b: R(rng(Math.min(cup, pf) - 8, Math.max(cup, pf) + 8), [y - 8, y + 8], rng(back - into * 12, back - into * 2)), c: "steel", tip: "hinge", stage: "door" });
  });
  out.parts["Hinge, cup Ø35, with mounting plate"] = n;
  out.parts["Spaanplaat screw 4 × 16 (hinges)"] = n * (r.plateD >= 5 ? 2 : 4);   // plates for Ø5 holes come with their own screws
  return out;
}

// confirmat: through the face of one board into the edge of the other
function joint(r, get) {
  const out = empty(), a0 = get(r.a), b0 = get(r.b);
  if (!a0 || !b0) { out.problems.push("joint: a board is missing"); return out; }
  const tryFace = (A, Bd) => {
    const ba = boundsOf(A), bb = boundsOf(Bd), k = A.axes[2];
    if (Bd.axes[2] === k) return null;
    let side = 0;
    if (Math.abs(bb[k][0] - ba[k][1]) < 0.5) side = 1; else if (Math.abs(bb[k][1] - ba[k][0]) < 0.5) side = -1;
    if (!side) return null;
    const others = [0, 1, 2].filter(x => x !== k), ov = others.map(x => [Math.max(ba[x][0], bb[x][0]), Math.min(ba[x][1], bb[x][1])]);
    if (ov.some(([p, q]) => q - p < 1)) return null;
    return { A, Bd, ba, bb, k, side, others, ov };
  };
  const J = tryFace(a0, b0) || tryFace(b0, a0);
  if (!J) { out.problems.push(`joint: ${a0.name} and ${b0.name} don't meet face to edge`); return out; }
  const { A, Bd, ba, bb, k, side, others, ov } = J, tB = Bd.axes[2];
  const run = others.find(x => x !== tB), runR = ov[others.indexOf(run)];
  const n = r.count || Math.max(2, Math.ceil((runR[1] - runR[0] - 2 * r.ends) / r.gap) + 1);
  const at0 = side > 0 ? ba[k][0] : ba[k][1], dir = dirS(k, side), c = mid(bb[tB]);
  const t = ba[k][1] - ba[k][0];
  spread(runR[0] + r.ends, runR[1] - r.ends, n).forEach(v => {
    const p = [0, 0, 0]; p[k] = at0; p[tB] = c; p[run] = v;
    out.holes.push({ on: A.id, at: p.slice(), dir, d: 7, depth: t, what: "confirmat: Ø7 through, countersunk", rule: r.id });
    const q = p.slice(); q[k] = at0 + side * t;
    out.holes.push({ on: Bd.id, at: q, dir, d: 5, depth: r.len - 5, what: "confirmat: Ø5 into the edge", rule: r.id });
    out.fittings.push({ type: "confirmat", on: A.id, at: p, dir, len: r.len });
  });
  out.parts[`Confirmat 7 × ${r.len}`] = n;
  return out;
}

function pins(r, get) {
  const out = empty(), P = get(r.piece);
  if (!P) { out.problems.push("shelf pins: the board is missing"); return out; }
  const b = boundsOf(P), t = P.axes[2], s = r.face === "+" ? 1 : -1;
  const face = s > 0 ? b[t][1] : b[t][0], dir = dirS(t, -s);
  const runA = P.axes[0] === 1 || P.axes[1] === 1 ? 1 : P.axes[0];
  const rowA = [P.axes[0], P.axes[1]].find(a => a !== runA);
  const rowAt = d => rowA === 2 ? b[2][1] - d : b[rowA][0] + d;      // rows are measured from the front edge
  const from = b[runA][0] + (r.from || Math.round((b[runA][1] - b[runA][0] - (r.count - 1) * r.pitch) / 2));   // from the board's bottom (or left) end
  for (let i = 0; i < r.count; i++) r.rows.forEach(d => {
    const p = [0, 0, 0]; p[t] = face; p[runA] = from + i * r.pitch; p[rowA] = rowAt(d);
    out.holes.push({ on: P.id, at: p, dir, d: r.d, depth: r.depth, what: "shelf-pin hole", rule: r.id });
  });
  return out;
}

function handle(r, get) {
  const out = empty(), door = get(r.door);
  if (!door) { out.problems.push("handle: the door is missing"); return out; }
  const b = boundsOf(door), t = door.axes[2], sideways = r.edge === "left" || r.edge === "right";
  const across = sideways ? 0 : 1, along = sideways ? 1 : 0;
  if (t === across || t === along) { out.problems.push(`handle: ${door.name} isn't facing the room`); return out; }
  const pos = r.edge === "left" ? b[0][0] + r.in : r.edge === "right" ? b[0][1] - r.in : r.edge === "top" ? b[1][1] - r.in : b[1][0] + r.in;
  const from = r.from || Math.round(mid(b[along]) - r.c2c / 2 - b[along][0]);
  const front = b[t][1], th = b[t][1] - b[t][0];
  const ps = [0, r.c2c].map(o => { const p = [0, 0, 0]; p[across] = pos; p[along] = b[along][0] + from + o; p[t] = front; return p; });
  ps.forEach(p => {
    out.holes.push({ on: door.id, at: p, dir: dirS(t, -1), d: 5, depth: th, what: "handle: Ø5 through", rule: r.id });
    out.fittings.push({ type: "cyl", on: door.id, at: p, dir: dirS(t, 1), r: 5, len: 30, c: "dark", tip: "handle" });
  });
  const barAt = ps[0].slice(); barAt[along] -= 30; barAt[t] = front + 36;
  out.fittings.push({ type: "cyl", on: door.id, at: barAt, dir: "+" + AX[along], r: 6, len: r.c2c + 60, c: "dark", tip: `handle, ${r.c2c} c/c` });
  out.parts[`Handle, ${r.c2c} mm c/c, with 2 bolts`] = 1;
  return out;
}

function hole(r, get) {
  const out = empty(), P = get(r.piece);
  if (!P) { out.problems.push("hole: the board is missing"); return out; }
  out.holes.push({ on: P.id, at: P.pos.map((v, a) => v + r.off[a]), dir: r.dir, d: r.d, depth: r.depth, what: r.what || "hole", rule: r.id });
  return out;
}


// ---------------- corner brackets ----------------
// Two flat steel plates bent at 90°, in the inside corner between a face of board A and a face of B
// (or a wall or the floor). faceA/faceB say which way each face looks: "+x" = the face looking towards +x.
const WALLS = { "wall:back": ["+z", 0], "wall:left": ["+x", 0], "wall:right": ["-x", "w"], "floor": ["+y", 0] };
const isWall = id => typeof id === "string" && id in WALLS;
function faceCoord(b, f) { const a = AX.indexOf(f[1]); return f[0] === "+" ? b[a][1] : b[a][0]; }
function bracketBoxes(c, n1, n2) {
  // the same shape as the hand-made fridge cupboard: legs 40 long, 20 wide, 2 thick
  const a1 = AX.indexOf(n1[1]), s1 = n1[0] === "+" ? 1 : -1, a2 = AX.indexOf(n2[1]), s2 = n2[0] === "+" ? 1 : -1;
  const w = 3 - a1 - a2, L = 40, t = 2;
  const span = (v, s, len) => s > 0 ? [v, v + len] : [v - len, v];
  const mk = (aT, sT, aL, sL) => { const q = []; q[aT] = span(c[aT], sT, t); q[aL] = span(c[aL], sL, L); q[w] = [c[w] - 10, c[w] + 10]; return B(q); };
  return [mk(a1, s1, a2, s2), mk(a2, s2, a1, s1)];
}
function bracket(r, get, ctx) {
  const out = empty(), A = get(r.a), wall = isWall(r.b), Bp = wall ? null : get(r.b);
  if (!A || (!wall && !Bp)) { out.problems.push("bracket: a board is missing"); return out; }
  const ba = boundsOf(A), fa = r.faceA, ia = AX.indexOf(fa[1]);
  let fb = r.faceB, ib, cb, bb = null;
  if (wall) { const [f, v] = WALLS[r.b]; fb = f; cb = v === "w" ? ctx.D.room.w : v; ib = AX.indexOf(fb[1]); }
  else { bb = boundsOf(Bp); ib = AX.indexOf(fb[1]); cb = faceCoord(bb, fb); }
  if (!fa || !fb || ia === ib) { out.problems.push(`bracket: ${A.name}'s face and ${wall ? r.b : Bp.name}'s face must be at right angles`); return out; }
  const run = 3 - ia - ib, ca = faceCoord(ba, fa);
  const rr = bb ? [Math.max(ba[run][0], bb[run][0]), Math.min(ba[run][1], bb[run][1])] : ba[run];
  if (rr[1] - rr[0] < 20) { out.problems.push(`bracket: ${A.name} and ${wall ? r.b : Bp.name} don't meet along a corner`); return out; }
  // positions: measured like everything else, from the left, the bottom or the front
  const at = r.at ? r.at.map(v => run === 2 ? rr[1] - v : rr[0] + v) : spread(rr[0] + r.ends, rr[1] - r.ends, r.count);
  at.forEach(v => {
    const c = [0, 0, 0]; c[ia] = ca; c[ib] = cb; c[run] = v;
    bracketBoxes(c, fa, fb).forEach(b => out.fittings.push({ type: "box", on: A.id, b, c: "steel", tip: wall ? "wall bracket" : `bracket ${A.name}–${Bp.name}` }));
  });
  out.parts["Corner bracket, small steel (~30 × 30)"] = at.length;
  out.parts["Spaanplaat screw 4 × 16"] = (wall ? 1 : 2) * at.length;
  if (wall) { const s = r.screw || "Screw 4 × 30 (into the wall)"; out.parts[s] = (out.parts[s] || 0) + at.length; }
  return out;
}

// ---------------- legs and plinth clips ----------------
// Adjustable cabinet legs under a group of boards that end at the same height (the cupboard's underside).
// x: positions from the left of the group, z: from its front.
function legSpots(r, get) {
  const ps = (r.pieces || []).map(get).filter(Boolean);
  if (!ps.length) return null;
  const bs = ps.map(boundsOf), lo = Math.min(...bs.map(b => b[1][0]));
  const g = [0, 2].map(a => [Math.min(...bs.map(b => b[a][0])), Math.max(...bs.map(b => b[a][1]))]);
  const xs = r.x || spread(g[0][0] + 30, g[0][1] - 30, Math.max(2, Math.ceil((g[0][1] - g[0][0] - 60) / 800) + 1)).map(v => v - g[0][0]);
  const zs = r.z || [80, Math.max(80, g[1][1] - g[1][0] - 80)];
  return { ps, lo, g, spots: xs.flatMap(x => zs.map(z => [g[0][0] + x, g[1][1] - z])) };
}
function legs(r, get) {
  const out = empty(), L = legSpots(r, get);
  if (!L) { out.problems.push("legs: no boards to stand on them"); return out; }
  if (L.lo < 40) out.problems.push(`legs: the boards they carry are only ${L.lo} off the floor`);
  L.spots.forEach(([x, z]) => {
    out.fittings.push({ type: "cyl", on: L.ps[0].id, at: [x, L.lo, z], dir: "-y", r: 35, len: 6, c: "dark", tip: "leg mounting plate" });
    out.fittings.push({ type: "cyl", on: L.ps[0].id, at: [x, 6, z], dir: "+y", r: 22, len: Math.max(1, L.lo - 12), c: "dark", tip: "adjustable leg", stage: "legs" });
    out.fittings.push({ type: "cyl", on: L.ps[0].id, at: [x, 0, z], dir: "+y", r: 30, len: 6, c: "dark", tip: "leg foot", stage: "legs" });
  });
  out.parts[`Adjustable cabinet leg, ${Math.round(L.lo)} mm`] = L.spots.length;
  out.parts["Spaanplaat screw 4 × 16"] = 4 * L.spots.length;
  return out;
}
// clips on the back of the plinth, one at each leg of the row nearest it
function clips(r, get, ctx) {
  const out = empty(), P = get(r.piece);
  const lr = ctx.rules.find(x => x.type === "legs" && (!r.legs || x.id === r.legs));
  const L = lr && legSpots(withDefaults(lr), get);
  if (!P || !L) { out.problems.push("plinth clips: they need the plinth board and a legs rule"); return out; }
  const b = boundsOf(P), back = b[2][0], ym = mid(b[1]);
  const zs = [...new Set(L.spots.map(s => s[1]))], z = zs.sort((p, q) => Math.abs(p - back) - Math.abs(q - back))[0];
  L.spots.filter(s => s[1] === z && s[0] > b[0][0] && s[0] < b[0][1]).forEach(([x]) => {
    out.fittings.push({ type: "box", on: P.id, b: [x - 15, x + 15, ym - 20, ym + 20, back - 20, back], c: "dark", tip: "plinth clip" });
    out.parts["Plinth clip"] = (out.parts["Plinth clip"] || 0) + 1;
    out.parts["Spaanplaat screw 4 × 16"] = (out.parts["Spaanplaat screw 4 × 16"] || 0) + 2;
  });
  return out;
}

// ---------------- any other fitting ----------------
// items: fittings in the 3D page's format (box b, cyl at/dir/r/len, cap, pin), measured from the piece's
// corner (its pos) so they move with it; without a piece, in room coordinates. buy: the shopping-list
// name (qty: how many to buy, default one per item). until: the step it comes off again (temporary).
function fitting(r, get) {
  const out = empty(), P = r.piece ? get(r.piece) : null;
  if (r.piece && !P) { out.problems.push("fitting: its board is missing"); return out; }
  const o = P ? P.pos : [0, 0, 0], items = r.items || [];
  items.forEach(it => {
    const x = { ...it };
    if (x.at) x.at = x.at.map((v, a) => v + o[a]);
    if (x.b) x.b = x.b.map((v, i) => v + o[i >> 1]);
    if (P) x.on = P.id;
    out.fittings.push(x);
  });
  if (r.buy) out.parts[r.buy] = r.qty ?? items.length;
  return out;
}

const RULES = { hinge, joint, pins, handle, hole, bracket, legs, clips, fitting };

// all hardware for a design: holes, fittings (3D), a parts count, and problems
export function hardwareOf(D) {
  const byId = new Map(D.items.map(i => [i.id, i]));
  const get = id => { const it = byId.get(id); return it && it.kind === "piece" ? it : null; };
  const all = { holes: [], fittings: [], parts: {}, problems: [], byRule: new Map() };
  const ctx = { D, rules: D.hardware || [] };
  (D.hardware || []).forEach(r0 => {
    const r = withDefaults(r0), f = RULES[r.type];
    if (!f) { all.problems.push(`unknown hardware "${r.type}"`); return; }
    const o = f(r, get, ctx);
    o.fittings.forEach(x => { x.rule = r.id; x.stage = x.stage || "fit"; });
    o.holes.forEach(h => { h.stage = h.stage || "drill"; });
    all.byRule.set(r.id, o);
    all.holes.push(...o.holes); all.fittings.push(...o.fittings); all.problems.push(...o.problems);
    Object.entries(o.parts).forEach(([k, v]) => { all.parts[k] = (all.parts[k] || 0) + v; });
  });
  // edge tape: piece.tape lists the taped edges in the board's own terms: "L-"/"L+" are the two ends, "W-"/"W+" the long edges
  const tapeM = {};
  D.items.forEach(it => {
    if (it.kind !== "piece" || !it.tape?.length) return;
    const len = it.tape.reduce((n, e) => n + (e[0] === "L" ? it.dims[1] : it.dims[0]), 0);
    const w = Math.round(it.dims[2]) + 4;
    tapeM[w] = (tapeM[w] || 0) + len;
  });
  Object.entries(tapeM).forEach(([w, mm]) => { all.parts[`Iron-on edge tape ${w} mm, metres (${(mm / 1000).toFixed(1)} m on the edges + 10%)`] = Math.ceil(mm * 1.1 / 1000); });
  all.tape = tapeM;
  // two holes in one board that run into each other (say a confirmat from each face at the same spot)
  const span = h => { const ax = AX.indexOf(h.dir[1]), e = h.at[ax] + (h.dir[0] === "+" ? h.depth : -h.depth); return [ax, Math.min(h.at[ax], e), Math.max(h.at[ax], e)]; };
  const deep = all.holes.filter(h => h.depth >= 9);
  for (let i = 0; i < deep.length; i++) for (let j = i + 1; j < deep.length; j++) {
    const a = deep[i], b = deep[j];
    if (a.on !== b.on || a.rule === b.rule || a.dir[1] !== b.dir[1]) continue;
    const [ax, a0, a1] = span(a), [, b0, b1] = span(b);
    if (Math.min(a1, b1) - Math.max(a0, b0) <= 0.5) continue;
    if ([0, 1, 2].filter(x => x !== ax).every(x => Math.abs(a.at[x] - b.at[x]) < (a.d + b.d) / 2)) all.problems.push(`${byId.get(a.on)?.name}: a ${a.what.split(":")[0]} hole runs into a ${b.what.split(":")[0]} hole`);
  }
  all.problems = [...new Set(all.problems)];
  return all;
}

// ---------------- describing a hole on its board ----------------
// Distances are from the left (x), the bottom (y) and the front edge (z), the way you'd mark them.
export const FACE = { "+x": "right face", "-x": "left face", "+y": "top face", "-y": "underside", "+z": "front face", "-z": "back face" };
export const EDGE = { "+x": "right end", "-x": "left end", "+y": "top end", "-y": "bottom end", "+z": "front edge", "-z": "back edge" };
const FROM = ["from the left", "from the bottom", "from the front"];
export function surfaceOf(piece, h) {
  // which surface a hole goes in: the face/edge it starts on (opposite to its direction)
  const a = AX.indexOf(h.dir[1]), out = (h.dir[0] === "+" ? "-" : "+") + h.dir[1];
  return { axis: a, key: out, name: (piece.axes[2] === a ? FACE : EDGE)[out], face: piece.axes[2] === a };
}
export function localOf(piece, h) {
  // its position on the board, measured like FROM says; for a hole in an edge, only the distance along that edge
  const b = boundsOf(piece), ax = AX.indexOf(h.dir[1]);
  const d = a => a === 2 ? b[2][1] - h.at[2] : h.at[a] - b[a][0];
  const t = piece.axes[2], mid = Math.abs(h.at[t] - (b[t][0] + b[t][1]) / 2) < 0.6;
  return { coords: [piece.axes[0], piece.axes[1]].filter(a => a !== ax).map(a => ({ a, v: d(a), from: FROM[a] })), edge: ax !== t, mid };
}
// a drilling list for one board, same-kind holes folded into rows: "22.5 from the left · 100, 736, 1372 from the bottom"
export function drillList(piece, holes) {
  const groups = new Map();
  holes.forEach(h => {
    const s = surfaceOf(piece, h), L = localOf(piece, h);
    const k = [s.name, h.d, r1(h.depth), h.what].join("|");
    if (!groups.has(k)) groups.set(k, { surface: s.name, face: s.face, d: h.d, depth: r1(h.depth), what: h.what, mid: L.mid, pts: [] });
    groups.get(k).pts.push(L.coords);
  });
  const list = vs => {
    vs = [...new Set(vs)].sort((x, y) => x - y);
    const st = vs.length > 4 && vs.every((v, i) => i === 0 || Math.abs(v - vs[i - 1] - (vs[1] - vs[0])) < 0.2) ? r1(vs[1] - vs[0]) : 0;
    return st ? `${vs[0]} to ${vs[vs.length - 1]}, every ${st}` : vs.join(", ");
  };
  return [...groups.values()].map(g => {
    let where;
    if (g.pts[0].length === 1) where = [`${list(g.pts.map(p => r1(p[0].v)))} ${g.pts[0][0].from}${g.mid ? ", in the middle of the edge" : ""}`];
    else {
      // fold on whichever coordinate gives fewer lines
      const fold = (k, o) => {
        const m = new Map();
        g.pts.forEach(p => { const v = r1(p[k].v); if (!m.has(v)) m.set(v, []); m.get(v).push(r1(p[o].v)); });
        return [...m].map(([v, os]) => `${v} ${g.pts[0][k].from} · ${list(os)} ${g.pts[0][o].from}`);
      };
      const A = fold(0, 1), Bv = fold(1, 0);
      where = A.length <= Bv.length ? A : Bv;
    }
    return { surface: g.surface, face: g.face, d: g.d, depth: g.depth, what: g.what, count: g.pts.length, where };
  });
}

// a taped edge ("L-", "W+"…) as the face it covers in room terms ("-y", "+z"…)
export const tapeFace = (it, e) => (e[1] === "+" ? "+" : "-") + AX[it.axes[e[0] === "L" ? 0 : 1]];
export const TAPE_EDGES = ["W+", "W-", "L+", "L-"];
