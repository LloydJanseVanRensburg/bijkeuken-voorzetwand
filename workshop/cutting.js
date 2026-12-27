// Cutting boards from stock: sheets (panel saw, guillotine cuts) and planks (one cut each).
// Pure functions, no page needed: the Workshop uses them and tests/run.mjs checks them.
//
// Sizes in mm. A piece is cut at piece.cutDims [L, W] when it has them (cut bigger, then scribed to fit
// on site), otherwise at piece.dims [L, W, T]. kerf = the saw cut, trim = taken off every sheet edge first.
import { r1 } from "./geom.js";

export const cutSize = it => it.cutDims ? [it.cutDims[0], it.cutDims[1]] : [it.dims[0], it.dims[1]];
const EPS = 1e-6;

// The pieces to cut from one stock: its own, plus the boards that other stock is made of when that stock is
// itself cut from this one (stock.from: a wide strip the store cuts, ripped into narrow pieces at home).
export function stockPieces(D, s, opts) {
  const own = D.items.filter(i => i.kind === "piece" && i.stock === s.id);
  const made = (D.stock || []).filter(t => t.from === s.id).flatMap(t => {
    const ps = D.items.filter(i => i.kind === "piece" && i.stock === t.id);
    return ps.length ? packSheets(t, ps, opts).sheets.map((_, i, all) => ({ kind: "piece", id: `${t.id}-${i}`, name: (t.code || t.name) + (all.length > 1 ? i + 1 : ""), stock: s.id, dims: [t.l, t.w, t.t], axes: [0, 1, 2], pos: [0, 0, 0] })) : [];
  });
  return own.concat(made);
}

// ---------------- sheets ----------------
// Two ways of laying the pieces out: longest first with the biggest offcut kept whole, and biggest first in
// rows across the sheet. The one with the fewest sheets wins, then the one with the fewest saw cuts.
export function packSheets(s, pcs, opts = {}) {
  const a = packWay(s, pcs, opts, false), b = packWay(s, pcs, opts, true);
  const cuts = r => r.sheets.reduce((n, sh) => n + cutOrder(s, sh, opts).length, 0);
  return b.sheets.length < a.sheets.length || (b.sheets.length === a.sheets.length && cuts(b) < cuts(a)) ? b : a;
}
// Guillotine packing: each piece into the free rectangle it fits most snugly (earlier sheets first). Placing
// a piece splits its rectangle with at most two straight saw cuts, kerf wide, and every cut is kept in a tree
// (sheet.tree), so the order to saw it in is exactly the order it was planned.
function packWay(s, pcs, { kerf = 4, trim = 0, rotate = true } = {}, rows = false) {
  const W = s.l - 2 * trim, H = s.w - 2 * trim;
  const sheets = [], tooBig = [];
  const order = pcs.slice().sort((a, b) => {
    const A = cutSize(a), B = cutSize(b);
    return (rows ? B[0] * B[1] - A[0] * A[1] : 0) || Math.max(B[0], B[1]) - Math.max(A[0], A[1]) || B[0] * B[1] - A[0] * A[1] || String(a.name).localeCompare(String(b.name));
  });
  order.forEach(it => {
    const [L, Wd] = cutSize(it);
    const orients = rotate && L !== Wd ? [[L, Wd, false], [Wd, L, true]] : [[L, Wd, false]];
    let best = null;
    sheets.forEach((sh, si) => sh.free.forEach((f, fi) => orients.forEach(([w, h, rot]) => {
      if (w <= f.w + EPS && h <= f.h + EPS) {
        const score = Math.min(f.w - w, f.h - h) + si * 1e7;
        if (!best || score < best.score) best = { score, si, fi, w, h, rot };
      }
    })));
    if (!best) {
      const o = orients.find(([w, h]) => w <= W + EPS && h <= H + EPS);
      if (!o) { tooBig.push(it); return; }
      const tree = { x: trim, y: trim, w: W, h: H };
      sheets.push({ free: [{ x: trim, y: trim, w: W, h: H, node: tree }], parts: [], tree });
      best = { si: sheets.length - 1, fi: 0, w: o[0], h: o[1], rot: o[2] };
    }
    const sh = sheets[best.si], f = sh.free[best.fi], { w, h } = best;
    sh.parts.push({ it, x: f.x, y: f.y, w, h, rot: best.rot });
    sh.free.splice(best.fi, 1);
    const rw = f.w - w - kerf, rh = f.h - h - kerf;
    // cut node N at `at` along axis ("x": a cut across x, i.e. at a given x): a = before the cut, b = after it
    const split = (N, axis, at) => {
      const a = { ...N }, b = { ...N }; delete a.cut; delete b.cut;
      if (axis === "x") { a.w = at - N.x; b.x = at + kerf; b.w = N.x + N.w - b.x; } else { a.h = at - N.y; b.y = at + kerf; b.h = N.y + N.h - b.y; }
      N.cut = { axis, at, a, b };
      return [a, b];
    };
    let N = f.node, right = null, below = null;
    // split along the shorter leftover first, so the bigger offcut stays in one piece (or always across, for rows)
    if (rows || f.w - w < f.h - h) {
      if (f.h - h > EPS) [N, below] = split(N, "y", f.y + h);          // across the whole width first
      if (f.w - w > EPS) [N, right] = split(N, "x", f.x + w);
    } else {
      if (f.w - w > EPS) [N, right] = split(N, "x", f.x + w);          // across the whole height first
      if (f.h - h > EPS) [N, below] = split(N, "y", f.y + h);
    }
    N.piece = it;
    if (right && rw > EPS) sh.free.push({ x: right.x, y: right.y, w: right.w, h: right.h, node: right });
    if (below && rh > EPS) sh.free.push({ x: below.x, y: below.y, w: below.w, h: below.h, node: below });
  });
  sheets.forEach(sh => { sh.used = sh.parts.reduce((a, p) => a + p.w * p.h, 0) / (s.l * s.w); });
  return { sheets, tooBig };
}

// ---------------- planks ----------------
// First fit, longest first; kerf between pieces, trim off each end of the plank.
export function packBars(s, pcs, { kerf = 4, trim = 0 } = {}) {
  const bars = [], tooBig = [], usable = s.l - 2 * trim;
  pcs.slice().sort((a, b) => cutSize(b)[0] - cutSize(a)[0] || String(a.name).localeCompare(String(b.name))).forEach(it => {
    const L = cutSize(it)[0];
    if (L > usable + EPS) { tooBig.push(it); return; }
    let bar = bars.find(b => b.end + (b.parts.length ? kerf : 0) + L <= trim + usable + EPS);
    if (!bar) { bar = { parts: [], end: trim }; bars.push(bar); }
    const x = bar.end + (bar.parts.length ? kerf : 0);
    bar.parts.push({ it, x, w: L });
    bar.end = x + L;
  });
  bars.forEach(b => { b.used = b.parts.reduce((a, p) => a + p.w, 0) / s.l; });
  return { bars, tooBig };
}

// ---------------- the order to saw a sheet ----------------
// The cuts in sawing order (each runs right across the piece being cut): what is being cut, where (measured
// from its left or top edge), and the two parts it leaves. A part with no piece in it is offcut.
export function cutOrder(s, sheet, { trim = 0 } = {}) {
  const cuts = [];
  if (trim > 0) cuts.push({ trim: true, text: `Trim ${trim} off all four edges: ${r1(s.l - 2 * trim)} × ${r1(s.w - 2 * trim)} left` });
  const has = N => !!(N.piece || (N.cut && (has(N.cut.a) || has(N.cut.b))));
  const walk = N => {
    if (!N.cut) return;
    const { axis, at, a, b } = N.cut;
    // a cut at a given x runs along y: lengthwise when y is the long side of what's being cut
    const runsAlong = axis === "x" ? N.h : N.w, across = axis === "x" ? N.w : N.h;
    cuts.push({ along: runsAlong >= across ? "lengthwise" : "crosswise", axis, of: [r1(N.w), r1(N.h)], at: r1(at - (axis === "x" ? N.x : N.y)),
      keep: [r1(a.w), r1(a.h)], rest: [r1(Math.max(0, b.w)), r1(Math.max(0, b.h))],
      piece: a.piece ? a.piece.name : null, restPiece: b.piece ? b.piece.name : null, restOffcut: !has(b) });
    walk(a); if (has(b)) walk(b);
  };
  walk(sheet.tree);
  return cuts;
}

// Every piece rectangle in a sheet's cut tree (for checking the tree against the layout).
export function treeLeaves(sheet) {
  const out = [];
  const walk = N => { if (N.piece) out.push(N); if (N.cut) { walk(N.cut.a); walk(N.cut.b); } };
  walk(sheet.tree);
  return out;
}
