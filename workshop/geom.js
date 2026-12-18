// Small helpers every page shares: an item's size and place in the room, rounding, and HTML escaping.
// Room coordinates in mm: x along the back wall, y up, z out from the back wall.

// an item's size along x, y and z (a piece's dims follow its axes; a pipe is dia wide; a box has its size)
export function sizeOf(it) {
  if (it.kind === "piece") { const s = [0, 0, 0]; it.axes.forEach((a, i) => { s[a] = it.dims[i]; }); return s; }
  if (it.kind === "pipe") { const s = [it.dia, it.dia, it.dia]; s[it.axis] = it.len; return s; }
  return it.size.slice();
}
// [[x0, x1], [y0, y1], [z0, z1]]
export const boundsOf = it => { const s = sizeOf(it); return [0, 1, 2].map(a => [it.pos[a], it.pos[a] + s[a]]); };
// [x0, x1, y0, y1, z0, z1], as the 3D page takes boxes
export const boxOf = it => boundsOf(it).flat();
export const r1 = v => Math.round(v * 10) / 10;
export const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
