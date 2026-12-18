// Furniture: things you place in a room to see if they fit, drawn as simple real-size shapes.
//
//   { kind: "furniture", type, name, size: [x, y, z], face: 0 | 1 | 2 | 3, pos }
//
// size is in room axes like a block's, so it is also the space it takes. face says where its front points:
// 0 out from the back wall (+z), 1 to the right (+x), 2 to the back wall (−z), 3 to the left (−x).
// Stairs climb away from their front: you step on at the front (or, with winders at the bottom, from the side).
// Stairs: { turn: "left" | "right" (which way you turn as you climb), wind: "top" | "bottom" | "both" | "none" (where
// the quarter turns are), closed: true (the side it turns to is boarded down to the floor: a cupboard under the stairs) }.
// Sizes are common ones (a 160 bed, a 60 kitchen unit); change them on the Piece tab to what you have.

export const CATALOGUE = [
  // group, type, name, [width, height, depth], lift (how high it hangs), what to draw
  ["Living", "sofa", "Sofa (3 seats)", [2100, 850, 900]],
  ["Living", "armchair", "Armchair", [850, 850, 850]],
  ["Living", "coffee", "Coffee table", [1100, 450, 600]],
  ["Living", "tvunit", "TV unit", [1600, 450, 400]],
  ["Living", "tv", "TV (55\")", [1230, 720, 60], 450],
  ["Living", "bookcase", "Bookcase", [800, 2000, 300]],
  ["Living", "rug", "Rug", [2000, 10, 1400]],
  ["Living", "plant", "Plant", [450, 1200, 450]],
  ["Dining", "table", "Dining table", [1600, 750, 900]],
  ["Dining", "chair", "Chair", [450, 900, 520]],
  ["Bedroom", "bed", "Double bed (160)", [1600, 1000, 2100]],
  ["Bedroom", "bed", "Bed (140)", [1400, 1000, 2100]],
  ["Bedroom", "bed", "Single bed (90)", [900, 900, 2100]],
  ["Bedroom", "wardrobe", "Wardrobe", [1000, 2000, 600]],
  ["Bedroom", "nightstand", "Bedside table", [450, 500, 400]],
  ["Bedroom", "desk", "Desk", [1400, 750, 700]],
  ["Kitchen", "run", "Kitchen run (base units + worktop)", [2400, 938, 620]],
  ["Kitchen", "wallrun", "Wall cabinets run", [2400, 700, 350], 1450],
  ["Kitchen", "hob", "Hob", [600, 10, 520], 938],
  ["Kitchen", "sink", "Sink and tap", [800, 280, 500], 938],
  ["Kitchen", "base", "Kitchen base unit (60)", [600, 900, 600]],
  ["Kitchen", "wall", "Kitchen wall unit (60)", [600, 700, 350], 1450],
  ["Kitchen", "tall", "Fridge (tall)", [600, 1850, 650]],
  ["Laundry", "washer", "Washing machine", [600, 850, 600]],
  ["Laundry", "washer", "Dryer", [600, 850, 620]],
  ["Bathroom", "toilet", "Toilet (wall-hung)", [380, 800, 600]],
  ["Bathroom", "basin", "Washbasin with cabinet", [600, 850, 460]],
  ["Bathroom", "shower", "Shower (90 × 90)", [900, 2000, 900]],
  ["Bathroom", "bath", "Bath", [1700, 600, 750]],
  ["House", "radiator", "Radiator", [1000, 600, 100], 150],
  ["House", "stairs", "Stairs (straight)", [800, 2900, 2900]],
  ["House", "stairs-turn", "Stairs (quarter turn at the top)", [830, 2900, 2600]],
  ["House", "stairs-turn", "Stairs (quarter turn at the bottom)", [830, 2900, 2600], 0, { wind: "bottom" }],
  ["House", "stairs-turn", "Stairs (turns at the bottom and the top)", [830, 2750, 2100], 0, { wind: "both" }],
  ["Garden", "leanto", "Overkapping (roof on posts)", [2180, 2300, 2010]],
  ["Garden", "corner", "Corner lounge sofa", [2000, 800, 2000]],
  ["Garden", "roundtable", "Round side table", [550, 450, 550]],
  ["Garden", "table", "Garden table", [1600, 750, 900]],
  ["Garden", "chair", "Garden chair", [450, 900, 520]],
  ["Garden", "tree", "Tree", [3000, 5000, 3000]],
  ["Garden", "shrub", "Shrub (conifer)", [700, 1100, 700]],
  ["Garden", "lowwall", "Low stone wall (planter)", [2500, 500, 400]],
  ["Garden", "lawn", "Lawn", [3000, 10, 2000]],
  ["Garden", "plant", "Grasses", [900, 1200, 900]],
  ["Garden", "pergola", "Pergola (open slats on posts)", [4000, 2400, 1500]],
  ["Garden", "pond", "Raised pond (stone)", [1400, 600, 4000]],
  ["Garden", "bbq", "Barbecue", [1300, 1150, 600]],
  ["Garden", "gardenbed", "Planting bed", [2000, 80, 1000]],
  ["Garden", "hedge", "Hedge", [3000, 900, 600]],
  ["Garden", "bench", "Garden bench", [1200, 850, 450]],
  ["Garden", "tree", "Shrub (big, loose)", [1600, 2400, 1600]]
].map(([group, type, name, size, lift, extra]) => ({ group, type, name, size, lift: lift || 0, extra: extra || {} }));

export const COLOURS = { fabric: 0x8d97a8, wood: 0xc9a577, white: 0xefeee9, dark: 0x3b4048, glass: 0xbfe0f2, steel: 0xb9c0c8, green: 0x6f9c5e, rug: 0xb07e69, pot: 0x9a6b4f, screen: 0x15181c,
  paint: 0xdcd6ca, cushion: 0xe4dccb, stone: 0x8f877a, grass: 0x6e9a4f, leaf: 0x4f7a43, bark: 0x6b5140, sheet: 0x3d4146, water: 0x3f5f66, soil: 0x5a4636 };

// ---------------- stairs ----------------
// A stair seen from above, in its own frame (u across 0 … W, v from its back 0 to its front D), for turns to the
// left; a right-turning one is the mirror image. You walk a line down the middle (the walking line): onto the front
// (or in from the u = 0 side, with winders at the bottom), straight towards the back, and (winders at the top) out
// over the u = 0 side. The steps are spread evenly along that line; in a turn each step is a wedge from the inside
// corner (the winders). Returns the treads, one per riser, bottom first: { poly, y } (y its top), plus the risers,
// the strings along the sides and a handrail on the outside.
function halfPlane(P, p, d, keep) {          // the part of convex polygon P where keep · cross(d, q − p) ≥ 0
  const f = q => keep * (d[0] * (q[1] - p[1]) - d[1] * (q[0] - p[0])), out = [];
  P.forEach((a, i) => {
    const b = P[(i + 1) % P.length], fa = f(a), fb = f(b);
    if (fa >= 0) out.push(a);
    if (fa >= 0 !== fb >= 0) { const t = fa / (fa - fb); out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); }
  });
  return out;
}
export function stairPlan(W, H, D, it = {}) {
  const wind = ["top", "bottom", "both", "none"].includes(it.wind) ? it.wind : "top";
  const bottom = (wind === "bottom" || wind === "both") && D >= W * 1.2, top = (wind === "top" || wind === "both") && D >= W * (bottom ? 2 : 1.2);
  const r = W / 2, a = bottom ? D - W : D, b = top ? W : 0, segs = [];
  // each piece of the walking line: its length, and the cut line at a point along it (through p, d pointing to the walker's right)
  // (w: the point on the walking line there)
  if (bottom) segs.push({ len: Math.PI / 2 * r, cut: t => { const th = t / r; return { p: [0, D - W], d: [Math.sin(th), Math.cos(th)], w: [r * Math.sin(th), D - W + r * Math.cos(th)] }; } });
  if (a > b) segs.push({ len: a - b, cut: t => ({ p: [r, a - t], d: [1, 0], w: [r, a - t] }) });
  if (top) segs.push({ len: Math.PI / 2 * r, cut: t => { const ph = t / r; return { p: [0, W], d: [Math.cos(ph), -Math.sin(ph)], w: [r * Math.cos(ph), W - r * Math.sin(ph)] }; } });
  const L = segs.reduce((s, g) => s + g.len, 0), n = Math.max(3, Math.round(H / 190)), rise = H / n;
  const cutAt = s => { for (const g of segs) { if (s <= g.len + 1e-9) return g.cut(Math.max(0, Math.min(g.len, s))); s -= g.len; } const g = segs[segs.length - 1]; return g.cut(g.len); };
  const cuts = Array.from({ length: n + 1 }, (_, k) => cutAt(L * k / n));
  const rect = [[0, 0], [W, 0], [W, D], [0, D]], on = (q, c) => Math.abs(c.d[0] * (q[1] - c.p[1]) - c.d[1] * (q[0] - c.p[0])) / Math.hypot(...c.d) < 0.5;
  const treads = [], risers = [], strings = [], rails = [];
  // which bits of the outline are open: where you step on and where you step off
  const opening = (e0, e1) => {
    const mid = [(e0[0] + e1[0]) / 2, (e0[1] + e1[1]) / 2], eq = (x, y) => Math.abs(x - y) < 0.5;
    if (eq(e0[0], 0) && eq(e1[0], 0)) return (bottom && mid[1] > D - W) || (top && mid[1] < W);
    if (eq(e0[1], D) && eq(e1[1], D)) return !bottom;
    if (eq(e0[1], 0) && eq(e1[1], 0)) return !top;
    return false;
  };
  const inner = (e0, e1) => Math.abs(e0[0]) < 0.5 && Math.abs(e1[0]) < 0.5;       // on the u = 0 side: the side it turns to
  for (let k = 1; k <= n; k++) {
    const c0 = cuts[k - 1], c1 = cuts[k];
    const poly = halfPlane(halfPlane(rect, c0.p, c0.d, -1), c1.p, c1.d, 1);
    if (poly.length < 3) continue;
    const y = k * rise;
    treads.push({ poly, y, at: cutAt(L * (k - 0.5) / n).w });
    // the riser under its front edge, set back 20 under the tread
    const front = poly.filter(q => on(q, c0));
    if (front.length >= 2) {
      const [A, B] = [front[0], front[front.length - 1]], dl = Math.hypot(...c0.d), m = [c0.d[1] / dl * 20, -c0.d[0] / dl * 20];
      risers.push({ poly: [A, B, [B[0] + m[0], B[1] + m[1]], [A[0] + m[0], A[1] + m[1]]], y0: y - rise, y1: y - 28 });
    }
    // strings: along each side of the outline this tread touches, from below the nosings to just above them
    poly.forEach((e0, i) => {
      const e1 = poly[(i + 1) % poly.length];
      const side = [[0, 0], [W, 0], [W, D], [0, D]].some((s, j, R) => { const s1 = R[(j + 1) % 4]; return Math.abs((s1[0] - s[0]) * (e0[1] - s[1]) - (s1[1] - s[1]) * (e0[0] - s[0])) < 1 && Math.abs((s1[0] - s[0]) * (e1[1] - s[1]) - (s1[1] - s[1]) * (e1[0] - s[0])) < 1; });
      if (!side || Math.hypot(e1[0] - e0[0], e1[1] - e0[1]) < 1 || opening(e0, e1)) return;
      const nose = q => (on(q, c0) ? k : on(q, c1) ? k + 1 : k + 0.5) * rise;
      strings.push({ e: [e0, e1], top: [nose(e0) + 60, nose(e1) + 60], inner: inner(e0, e1) });
      if (!inner(e0, e1)) rails.push({ e: [e0, e1], top: [nose(e0) + 850, nose(e1) + 850] });
    });
  }
  return { treads, risers, strings, rails, rise, n };
}


// Parts in the furniture's own frame: u across its width (0 … W), y up (0 … H), v from its back (0) to its front (D).
// Each part is { b: [u0, u1, y0, y1, v0, v1], c } or a round one { cyl: [u, y, r, v0, v1], c } facing the front.
function partsLocal(type, W, H, D, it = {}) {
  const box = (u0, u1, y0, y1, v0, v1, c) => ({ b: [u0, u1, y0, y1, v0, v1], c });
  const oct = (u, v, rr) => Array.from({ length: 8 }, (_, i) => [u + rr * Math.cos((i + 0.5) * Math.PI / 4), v + rr * Math.sin((i + 0.5) * Math.PI / 4)]);
  const legs = (t, h, c = "wood", inset = 30) => [[inset, inset], [W - inset - t, inset], [inset, D - inset - t], [W - inset - t, D - inset - t]].map(([u, v]) => box(u, u + t, 0, h, v, v + t, c));
  const arm = Math.min(200, W * 0.12), seat = Math.min(450, H * 0.5);
  switch (type) {
    case "sofa": case "armchair": return [
      box(0, W, 80, seat, 0, D, "fabric"), box(0, W, seat, H, 0, Math.min(220, D * 0.25), "fabric"),
      box(0, arm, seat, Math.min(H, seat + 220), 0, D, "fabric"), box(W - arm, W, seat, Math.min(H, seat + 220), 0, D, "fabric"),
      ...legs(40, 80, "dark", 40)];
    case "bed": {
      const head = 60, pill = W >= 1200 ? [[60, W / 2 - 30], [W / 2 + 30, W - 60]] : [[60, W - 60]];
      return [box(0, W, 100, 300, head, D, "wood"), box(0, W, 0, H, 0, head, "wood"), box(30, W - 30, 300, 520, head, D - 30, "white"),
        ...pill.map(([a, b]) => box(a, b, 520, 600, head + 40, head + 440, "white")), ...legs(50, 100, "wood", 20)];
    }
    case "table": case "coffee": case "desk": return [box(0, W, H - 30, H, 0, D, "wood"), ...legs(60, H - 30)];
    case "chair": return [box(0, W, 430, 470, 0, D, "wood"), box(0, W, 470, H, 0, 30, "wood"), ...legs(30, 430, "wood", 10)];
    case "bookcase": {
      const t = 18, n = Math.max(2, Math.round(H / 380)), out = [box(0, t, 0, H, 0, D, "wood"), box(W - t, W, 0, H, 0, D, "wood"), box(t, W - t, 0, 60, 0, D, "wood"), box(t, W - t, H - t, H, 0, D, "wood"), box(t, W - t, 60, H - t, 0, 8, "wood")];
      for (let i = 1; i < n; i++) out.push(box(t, W - t, H * i / n, H * i / n + t, 8, D, "wood"));
      return out;
    }
    case "nightstand": case "tvunit": case "base": case "wall": case "wardrobe": case "tall": {
      // a carcass on a plinth (wall units hang), doors on the front with a handle each
      const hangs = type === "wall", y0 = hangs ? 0 : 100, tallOne = type === "wardrobe" || type === "tall";
      const out = [box(0, W, y0, H, 0, D - 18, "white")];
      if (!hangs) out.push(box(0, W, 0, y0, 0, D - 60, "dark"));
      const fronts = W >= 800 ? 2 : 1;
      for (let i = 0; i < fronts; i++) {
        const u0 = W * i / fronts + 2, u1 = W * (i + 1) / fronts - 2, hu = fronts === 2 && i === 1 ? u0 + 40 : u1 - 52;
        out.push(box(u0, u1, y0 + 2, H - 2, D - 18, D, type === "tall" ? "white" : "wood"));
        const hy = hangs ? 60 : tallOne ? (y0 + H) / 2 : H - 80, hh = tallOne ? 150 : 6;
        out.push(box(hu, hu + 12, hy - hh, hy + hh, D, D + 25, "steel"));
      }
      if (type === "base") out.push(box(0, W, H, H + 38, 0, D + 20, "dark"));      // the worktop on it
      return out;
    }
    case "tv": return [box(0, W, 0, H, D - 40, D, "screen"), box(W / 2 - 150, W / 2 + 150, 0, H * 0.6, 0, D - 40, "dark")];
    case "washer": return [box(0, W, 0, H, 0, D - 5, "white"), { cyl: [W / 2, H * 0.48, Math.min(W, H) * 0.27, D - 5, D + 20], c: "glass" }, box(30, W - 30, H - 120, H - 30, D - 5, D, "steel")];
    case "toilet": return [box(W / 2 - 200, W / 2 + 200, 0, H, 0, 120, "white"), box(W / 2 - 180, W / 2 + 180, 280, 420, 120, D, "white")];
    case "basin": return [box(0, W, H - 140, H, 0, D, "white"), box(20, W - 20, H - 640, H - 140, 0, D - 30, "wood"), box(W / 2 - 15, W / 2 + 15, H, H + 180, 30, 160, "steel")];
    case "shower": return [box(0, W, 0, 50, 0, D, "white"), box(0, 8, 50, H, 0, D, "glass"), box(0, W * 0.65, 50, H, D - 8, D, "glass"), box(W - 150, W - 120, 1000, H, 20, 60, "steel")];
    case "bath": { const t = 60; return [box(0, W, 0, 80, 0, D, "white"), box(0, W, 80, H, 0, t, "white"), box(0, W, 80, H, D - t, D, "white"), box(0, t, 80, H, t, D - t, "white"), box(W - t, W, 80, H, t, D - t, "white")]; }
    case "radiator": { const out = [box(0, W, 0, H, 0, D, "white")]; for (let u = 50; u < W - 30; u += 100) out.push(box(u, u + 20, 20, H - 20, D, D + 4, "white")); return out; }
    case "rug": return [box(0, W, 0, Math.max(H, 4), 0, D, "rug")];
    case "plant": return [box(W * 0.2, W * 0.8, 0, H * 0.3, D * 0.2, D * 0.8, "pot"), box(0, W, H * 0.3, H, 0, D, "green")];
    case "stairs": case "stairs-turn": {
      // closed stairs: treads with risers under them, strings along the sides, a handrail on the outside
      const S = stairPlan(W, H, D, type === "stairs" ? { wind: "none" } : it), R = it.turn === "right";
      const U = q => R ? [W - q[0], q[1]] : q, out = [];
      S.treads.forEach(t => out.push({ prism: t.poly.map(U), y: [t.y - 28, t.y], c: "white", role: "tread", at: U(t.at) }));
      S.risers.forEach(t => out.push({ prism: t.poly.map(U), y: [t.y0, t.y1], c: "paint" }));
      const T = 32;
      S.strings.forEach(sg => {
        const [e0, e1] = sg.e, dx = e1[0] - e0[0], dv = e1[1] - e0[1], l = Math.hypot(dx, dv) || 1;
        // inward: the side of the edge the stair is on (the outline runs clockwise in u, v)
        let nIn = [-dv / l, dx / l]; const mid = [(e0[0] + e1[0]) / 2 + nIn[0] * 5, (e0[1] + e1[1]) / 2 + nIn[1] * 5];
        if (mid[0] < 0 || mid[0] > W || mid[1] < 0 || mid[1] > D) nIn = [-nIn[0], -nIn[1]];
        const low = (q, tp) => sg.inner && it.closed ? 0 : Math.max(0, tp - 360);
        const ring = (y0, y1) => [[e0[0], y0, e0[1]], [e1[0], y1, e1[1]], [e1[0] + nIn[0] * T, y1, e1[1] + nIn[1] * T], [e0[0] + nIn[0] * T, y0, e0[1] + nIn[1] * T]];
        out.push({ hex: [...ring(low(e0, sg.top[0]), low(e1, sg.top[1])), ...ring(sg.top[0], sg.top[1])].map(([u, y, v]) => [...U([u, v]), y]).map(([u, v, y]) => [u, y, v]), c: "white" });
      });
      S.rails.forEach(rl => {
        const [e0, e1] = rl.e, dx = e1[0] - e0[0], dv = e1[1] - e0[1], l = Math.hypot(dx, dv) || 1;
        let nIn = [-dv / l, dx / l]; const mid = [(e0[0] + e1[0]) / 2 + nIn[0] * 5, (e0[1] + e1[1]) / 2 + nIn[1] * 5];
        if (mid[0] < 0 || mid[0] > W || mid[1] < 0 || mid[1] > D) nIn = [-nIn[0], -nIn[1]];
        const o0 = 60, o1 = 100, ring = y => [[e0[0] + nIn[0] * o0, y[0], e0[1] + nIn[1] * o0], [e1[0] + nIn[0] * o0, y[1], e1[1] + nIn[1] * o0], [e1[0] + nIn[0] * o1, y[1], e1[1] + nIn[1] * o1], [e0[0] + nIn[0] * o1, y[0], e0[1] + nIn[1] * o1]];
        out.push({ hex: [...ring([rl.top[0] - 40, rl.top[1] - 40]), ...ring(rl.top)].map(([u, y, v]) => [...U([u, v]), y]).map(([u, v, y]) => [u, y, v]), c: "wood" });
      });
      return out;
    }
    // ---- garden ----
    case "leanto": {
      // a lean-to roof: posts at the open front, beams, rafters and corrugated sheets (the last third clear), sloping to the front
      const P = 70, fall = 150, out = [box(0, P, 0, H - fall, D - P, D, "wood"), box(W - P, W, 0, H - fall, D - P, D, "wood"), box(0, W, H - fall - 150, H - fall, D - P, D, "wood")];
      out.push(box(0, W, H - 150, H, 0, P, "wood"));
      for (let u = 0; u <= W - 50; u += Math.max(400, (W - 50) / Math.round((W - 50) / 600))) out.push({ hex: [[u, H - 150, 0], [u + 50, H - 150, 0], [u + 50, H - fall - 150, D], [u, H - fall - 150, D], [u, H, 0], [u + 50, H, 0], [u + 50, H - fall, D], [u, H - fall, D]], c: "wood" });
      const sheet = (u0, u1, c) => ({ hex: [[u0, H, 0], [u1, H, 0], [u1, H - fall - 10, D], [u0, H - fall - 10, D], [u0, H + 8, 0], [u1, H + 8, 0], [u1, H - fall - 2, D], [u0, H - fall - 2, D]], c });
      out.push(sheet(0, W * 0.68, "sheet"), sheet(W * 0.68, W, "glass"));
      return out;
    }
    case "corner": {
      // an L of garden sofa: a white frame with cushions, along the back and down the right
      const d = Math.min(800, W / 2, D / 2), seat = 400, out = [];
      const wing = (u0, u1, v0, v1, backAt) => {
        out.push(box(u0, u1, 0, seat - 120, v0, v1, "white"), box(u0 + 20, u1 - 20, seat - 120, seat, v0 + 20, v1 - 20, "cushion"));
        out.push(backAt === "v" ? box(u0, u1, seat, H, v0, v0 + 200, "cushion") : box(u1 - 200, u1, seat, H, v0, v1, "cushion"));
      };
      wing(0, W, 0, d, "v"); wing(W - d, W, d, D, "u");
      out.push(box(0, 40, seat - 120, seat + 220, 0, d, "white"), box(W - d, W, seat - 120, seat + 220, D - 40, D, "white"));
      return out;
    }
    case "pergola": {
      // open wooden slats on rafters, on posts along the open front (the back rests on the wall behind)
      const P = 90, n = Math.max(1, Math.ceil(W / 2500)), out = [];
      for (let i = 0; i <= n; i++) { const u = Math.min(W - P, i * (W - P) / n); out.push(box(u, u + P, 0, H - 200, D - P - 30, D - 30, "wood")); }
      out.push(box(0, W, H - 200, H, D - 100, D - 30, "wood"), box(0, W, H - 200, H - 100, 0, 60, "wood"));
      const r = Math.max(1, Math.round(W / 600));
      for (let i = 0; i <= r; i++) { const u = Math.min(W - 50, i * (W - 50) / r); out.push(box(u, u + 50, H - 150, H, 0, D, "wood")); }
      for (let v = 40; v < D - 20; v += 160) out.push(box(0, W, H, H + 40, v, v + 45, "wood"));
      return out;
    }
    case "pond": {
      // a raised pond: a stone wall round it, the water just under its top, a board along the top
      const t = 250, out = [box(0, W, 0, H, 0, t, "stone"), box(0, W, 0, H, D - t, D, "stone"), box(0, t, 0, H, t, D - t, "stone"), box(W - t, W, 0, H, t, D - t, "stone")];
      out.push(box(t, W - t, 0, H - 150, t, D - t, "water"));
      out.push(box(0, W, H, H + 30, 0, t, "dark"), box(0, W, H, H + 30, D - t, D, "dark"), box(0, t, H, H + 30, t, D - t, "dark"), box(W - t, W, H, H + 30, t, D - t, "dark"));
      return out;
    }
    case "bbq": {
      const sh = Math.min(280, W * 0.22), b0 = sh, b1 = W - sh;
      return [...[[b0 + 20, 40], [b1 - 60, 40], [b0 + 20, D - 80], [b1 - 60, D - 80]].map(([u, v]) => box(u, u + 40, 0, H * 0.72, v, v + 40, "dark")),
        box(b0, b1, H * 0.2, H * 0.24, 40, D - 40, "dark"), box(b0, b1, H * 0.62, H * 0.82, 60, D - 60, "dark"), box(b0 + 20, b1 - 20, H * 0.82, H, 90, D - 90, "dark"),
        box(0, b0, H * 0.7, H * 0.72, 120, D - 120, "dark"), box(b1, W, H * 0.7, H * 0.72, 120, D - 120, "dark")];
    }
    case "gardenbed": return [box(0, W, 0, Math.max(H, 20), 0, D, "soil")];
    case "hedge": return [box(0, W, 0, H * 0.85, 0, D, "leaf"), box(40, W - 40, H * 0.85, H, 40, D - 40, "leaf")];
    case "bench": return [box(0, W, 400, 440, 0, D * 0.9, "dark"), box(0, W, 480, H, D * 0.85, D, "dark"), ...[[20, 20], [W - 60, 20], [20, D - 60], [W - 60, D - 60]].map(([u, v]) => box(u, u + 40, 0, 400, v, v + 40, "dark"))];
    case "roundtable": { const o = oct(W / 2, D / 2, Math.min(W, D) / 2); return [{ prism: o, y: [H - 20, H], c: "dark" }, ...[[0.25, 0.25], [0.75, 0.25], [0.5, 0.8]].map(([a, b]) => box(W * a - 12, W * a + 12, 0, H - 20, D * b - 12, D * b + 12, "dark"))]; }
    case "tree": {
      const t = Math.max(120, Math.min(W, D) * 0.08), out = [{ prism: oct(W / 2, D / 2, t), y: [0, H * 0.45], c: "bark" }];
      [[0.4, 0.55, 0.42], [0.55, 0.82, 0.5], [0.78, 1, 0.34]].forEach(([y0, y1, k]) => out.push({ prism: oct(W / 2, D / 2, Math.min(W, D) * k), y: [H * y0, H * y1], c: "leaf", role: "crown" }));      // (you walk under or brush through the crown)
      return out;
    }
    case "shrub": return [{ prism: oct(W / 2, D / 2, Math.min(W, D) * 0.5), y: [0, H * 0.4], c: "leaf" }, { prism: oct(W / 2, D / 2, Math.min(W, D) * 0.36), y: [H * 0.4, H * 0.75], c: "leaf" }, { prism: oct(W / 2, D / 2, Math.min(W, D) * 0.2), y: [H * 0.75, H], c: "leaf" }];
    case "lowwall": return [box(0, W, 0, H, 0, D, "stone"), box(60, W - 60, H - 40, H, 60, D - 60, "bark")];
    case "lawn": return [box(0, W, 0, Math.max(H, 4), 0, D, "grass")];
    case "run": case "wallrun": {
      // a row of units about 60 wide; base units stand on a plinth under one worktop, wall units hang
      const hangs = type === "wallrun", n = Math.max(1, Math.round(W / 600)), y0 = hangs ? 0 : 100, yt = hangs ? H : H - 38, out = [];
      out.push(box(0, W, y0, yt, 0, D - 38, "white"));
      if (!hangs) { out.push(box(0, W, 0, y0, 0, D - 80, "dark")); out.push(box(0, W, yt, H, 0, D, "dark")); }
      for (let i = 0; i < n; i++) {
        const u0 = W * i / n + 2, u1 = W * (i + 1) / n - 2, fd = hangs ? D : D - 20;
        out.push(box(u0, u1, y0 + 2, yt - 2, fd - 18, fd, "wood"));
        const hy = hangs ? 60 : yt - 70;
        out.push(box(u1 - 60, u1 - 48, hy - 6, hy + 6, fd, fd + 25, "steel"));
      }
      return out;
    }
    case "hob": return [box(0, W, 0, Math.max(H, 6), 0, D, "screen")];
    case "sink": return [box(0, W, 0, 10, 0, D, "steel"), box(60, W - 60, 0, 12, 60, D - 60, "dark"), box(W / 2 - 15, W / 2 + 15, 0, H, 20, 60, "steel"), box(W / 2 - 15, W / 2 + 15, H - 30, H, 60, 200, "steel")];
    default: return [box(0, W, 0, H, 0, D, "white")];
  }
}

// the parts in room coordinates: boxes [x0, x1, y0, y1, z0, z1] (or round ones, along x or z) with their colour
export function furnitureParts(it) {
  const f = ((it.face || 0) % 4 + 4) % 4, [sx, H, sz] = it.size, W = f % 2 ? sz : sx, D = f % 2 ? sx : sz;
  // own frame (u across, v back → front) to room (x, z), for each way it can face
  const map = (u, v) => [[u, v], [v, W - u], [W - u, D - v], [D - v, u]][f];
  const [px, py, pz] = it.pos;
  const P3 = ([u, y, v]) => { const [x, z] = map(u, v); return [px + x, py + y, pz + z]; };
  const bbox = pts => [Math.min(...pts.map(p => p[0])), Math.max(...pts.map(p => p[0])), Math.min(...pts.map(p => p[1])), Math.max(...pts.map(p => p[1])), Math.min(...pts.map(p => p[2])), Math.max(...pts.map(p => p[2]))];
  return partsLocal(it.type, W, H, D, it).map(p => {
    if (p.prism || p.hex) {
      // a shape that isn't a box: a plan polygon stood up (prism), or a box pulled out of square (hex: 4 corners at
      // the bottom, then the same 4 at the top). Sent on as triangles (mesh) with its outline from above.
      const ring0 = p.prism ? p.prism.map(([u, v]) => P3([u, p.y[0], v])) : p.hex.slice(0, 4).map(P3);
      const ring1 = p.prism ? p.prism.map(([u, v]) => P3([u, p.y[1], v])) : p.hex.slice(4, 8).map(P3);
      const m = [], tri = (a, b, c) => m.push(...a, ...b, ...c), k = ring0.length;
      for (let i = 1; i + 1 < k; i++) { tri(ring0[0], ring0[i + 1], ring0[i]); tri(ring1[0], ring1[i], ring1[i + 1]); }
      for (let i = 0; i < k; i++) { const j = (i + 1) % k; tri(ring0[i], ring0[j], ring1[j]); tri(ring0[i], ring1[j], ring1[i]); }
      const all = [...ring0, ...ring1];
      return Object.assign({ box: bbox(all), c: p.c, mesh: m, outline: hull(all.map(q => [q[0], q[2]])) }, p.role ? { role: p.role } : {}, p.at ? { at: P3([p.at[0], 0, p.at[1]]).filter((_, i) => i !== 1) } : {});
    }
    if (p.cyl) {
      const [u, y, r, v0, v1] = p.cyl, a = map(u - r, v0), b = map(u + r, v1);
      const box = [px + Math.min(a[0], b[0]), px + Math.max(a[0], b[0]), py + y - r, py + y + r, pz + Math.min(a[1], b[1]), pz + Math.max(a[1], b[1])];
      return { box, c: p.c, axis: f % 2 ? 0 : 2 };
    }
    const [u0, u1, y0, y1, v0, v1] = p.b, a = map(u0, v0), b = map(u1, v1);
    return { box: [px + Math.min(a[0], b[0]), px + Math.max(a[0], b[0]), py + y0, py + y1, pz + Math.min(a[1], b[1]), pz + Math.max(a[1], b[1])], c: p.c };
  });
}

// Stairs on a floor plan, as drawn on Dutch plans: on the floor they start from, the treads up to the cut (1.3 m up)
// and the walking line from the bottom step; on the floor above, the rest of the treads (seen down the stairwell)
// and the walking line on up to an arrow at the top. Returns { low, high: [[x, z]…] tread outlines, line: [[x, z]…]
// the walking line through every tread, cut: how many treads are below the cut, y0, y1 (bottom and top) }.
export function stairOnPlan(it, cut = 1300) {
  const T = furnitureParts(it).filter(p => p.role === "tread"), y0 = it.pos[1];
  const k = T.filter(t => t.box[3] - y0 <= cut).length;
  return { low: T.slice(0, k).map(t => t.outline), high: T.slice(k).map(t => t.outline), line: T.map(t => t.at), cut: k, y0, y1: y0 + it.size[1] };
}

// the convex outline of plan points (for drawing a part from above)
function hull(P) {
  const pts = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo = [], hi = [];
  pts.forEach(p => { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 0) lo.pop(); lo.push(p); });
  pts.slice().reverse().forEach(p => { while (hi.length >= 2 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 0) hi.pop(); hi.push(p); });
  return lo.slice(0, -1).concat(hi.slice(0, -1));
}

// a new piece of furniture from the catalogue (index or type), facing out from the back wall
export function newFurniture(k) {
  const e = typeof k === "number" ? CATALOGUE[k] : CATALOGUE.find(c => c.name === k) || CATALOGUE.find(c => c.type === k);
  if (!e) throw new Error(`no furniture "${k}"`);
  return Object.assign({ kind: "furniture", type: e.type, name: e.name, size: e.size.slice(), face: 0, pos: [0, e.lift, 0] }, e.type === "stairs-turn" ? { turn: "right", wind: "top" } : {}, JSON.parse(JSON.stringify(e.extra)));
}
// a quarter turn on the spot (around the up axis), keeping its middle where it is
export function turnFurniture(it) {
  const cx = it.pos[0] + it.size[0] / 2, cz = it.pos[2] + it.size[2] / 2;
  it.face = ((it.face || 0) + 1) % 4;
  [it.size[0], it.size[2]] = [it.size[2], it.size[0]];
  it.pos[0] = Math.round(cx - it.size[0] / 2); it.pos[2] = Math.round(cz - it.size[2] / 2);
}
// furniture that may run up through a ceiling (stairs go through the floor above)
export const passesCeiling = it => it.kind === "furniture" && it.type.startsWith("stairs");
