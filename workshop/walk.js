// Walking through a design as the 1.80 m person: what you stand on and what stops you.
//
// Floors are the rooms' floors (not stairwells), the treads of stairs and the ground (y 0) everywhere outside, so
// you can walk out into the garden, up the stairs, and fall down a stairwell. Walls stop you between your knees and
// your head: anything you could step over (a threshold, a rug, a step up to 330) doesn't, and neither does anything
// over your head (a door's lintel). Doors open as you walk up to them. Furniture stops you; the parts of stairs
// other than their treads (strings, the panel under them, the handrail) too. Doors: put them in `dyn` as they swing.
import { houseShells, isHouse, wallThickness } from "./house.js";
import { wallSolids, planPoints } from "./room.js";
import { furnitureParts } from "./furniture.js";

export const EYE = 1650, RADIUS = 200, STEP = 330, TALL = 1800;

function inPoly(P, x, z) {
  let c = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) {
    const [xi, zi] = P[i], [xj, zj] = P[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) c = !c;
  }
  return c;
}
const segDist = (x, z, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2));
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
};
const rectDist = (x, z, b) => Math.hypot(Math.max(b[0] - x, 0, x - b[1]), Math.max(b[4] - z, 0, z - b[5]));

// The world to walk in: { floorAt(x, z, feet), standAt(x, z, feet), blocked(x, z, feet), doors, floors, walls, blocks }.
export function walkWorld(D, shells = houseShells(D)) {
  const floors = [], walls = [], blocks = [], doors = [];
  shells.forEach(e => { if (!e.R.void) floors.push({ poly: planPoints(e.R), y: e.base, name: e.R.name }); });
  const addFace = f => {
    if (Math.abs(f.inward[1]) > 0.5) return;                       // floors, ceilings, the tops of walls
    const P = f.quad.map(q => [q[0], q[2]]);
    let b = P[0], best = 0;
    P.forEach(p => { const d = Math.hypot(p[0] - P[0][0], p[1] - P[0][1]); if (d > best) { best = d; b = p; } });
    if (best < 1) return;
    const w = { a: P[0], b, y0: Math.min(...f.quad.map(q => q[1])), y1: Math.max(...f.quad.map(q => q[1])) };
    if (/\(door\)$/.test(f.name || "")) doors.push(w); else walls.push(w);
  };
  shells.forEach(e => e.shell.faces.forEach(addFace));
  if (isHouse(D)) shells.forEach(e => wallSolids(e.Ro, wallThickness(D, e.R), e.base).forEach(addFace));
  (D.items || []).forEach(it => {
    if (it.kind === "furniture") {
      const ps = furnitureParts(it), stairs = it.type.startsWith("stairs");
      ps.forEach(p => {
        if (p.role === "tread") floors.push({ poly: p.outline, y: p.box[3], name: it.name, tread: true });
        else if (p.role !== "crown" && (!stairs || p.c !== "paint")) blocks.push(p.box);      // not the risers (you step over those), not a tree's crown
      });
    } else if (it.kind === "box") blocks.push([it.pos[0], it.pos[0] + it.size[0], it.pos[1], it.pos[1] + it.size[1], it.pos[2], it.pos[2] + it.size[2]]);
  });
  // a wall under a stair stops at the stair's underside (the stair runs over the toilet, the hall's cupboard): cut long
  // walls into short bits and lower each bit that has treads well above its foot
  const treads = floors.filter(f => f.tread);
  const cutWalls = walls.splice(0).flatMap(w => {
    const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]), n = Math.max(1, Math.ceil(L / 250));
    return Array.from({ length: n }, (_, i) => {
      const t0 = i / n, t1 = (i + 1) / n, at = t => [w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t], m = at((t0 + t1) / 2);
      let y1 = w.y1;
      treads.forEach(f => { if (f.y >= w.y0 + 1200 && f.y < w.y1 + 300 && inPoly(f.poly, m[0], m[1])) y1 = Math.min(y1, f.y - 250); });
      return { a: at(t0), b: at(t1), y0: w.y0, y1 };
    });
  });
  walls.push(...cutWalls);
  // the highest floor at (x, z) you can step onto from `feet` (the ground, y 0, is everywhere)
  const floorAt = (x, z, feet) => {
    let y = 0 <= feet + STEP ? 0 : -Infinity;
    floors.forEach(f => { if (f.y > y && f.y <= feet + STEP && inPoly(f.poly, x, z)) y = f.y; });
    return y;
  };
  // what you stand on: the highest floor under any part of your feet
  const standAt = (x, z, feet) => {
    const r = RADIUS * 0.7;
    return Math.max(...[[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].map(([dx, dz]) => floorAt(x + dx, z + dz, feet)));
  };
  const blocked = (x, z, feet) => {
    const lo = feet + STEP, hi = feet + TALL;
    return walls.some(w => w.y1 > lo && w.y0 < hi && segDist(x, z, w.a, w.b) < RADIUS)
      || (world.dyn || []).some(w => w.y1 > lo && w.y0 < hi && segDist(x, z, w.a, w.b) < RADIUS * 0.6)
      || blocks.some(b => b[3] > lo && b[2] < hi && rectDist(x, z, b) < RADIUS);
  };
  // dyn: walls that move (doors, as they open), set by whoever is walking
  const world = { floorAt, standAt, blocked, doors, floors, walls, blocks, dyn: [] };
  return world;
}

// One step of walking: from state s ({ x, z, feet, vy }) moving by (dx, dz) over dt seconds. Slides along walls,
// steps up onto stairs, falls when there's nothing underfoot. Returns the new state.
export function walkStep(world, s, dx, dz, dt) {
  let { x, z, feet, vy = 0 } = s;
  const free = (nx, nz) => !world.blocked(nx, nz, feet) || world.blocked(x, z, feet);    // stuck already: let it walk out
  if (dx || dz) {
    if (free(x + dx, z + dz)) { x += dx; z += dz; }
    else if (dx && free(x + dx, z)) x += dx;
    else if (dz && free(x, z + dz)) z += dz;
  }
  const ground = world.standAt(x, z, feet);
  if (ground >= feet) { feet = ground; vy = 0; }
  else { vy += 9810 * dt; feet = Math.max(ground, feet - vy * dt); if (feet === ground) vy = 0; }
  return { x, z, feet, vy };
}
