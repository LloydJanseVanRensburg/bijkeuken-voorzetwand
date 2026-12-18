// Fridge cupboard, Part 2 of the bijkeuken: the 3D build, step by step.
// Same numbers as cupboard.html (cut list) and cupboard-build.html (the written guide).
//
// Units: millimetres. Room coordinates, as on the plan:
//   x along the OSB wall from the exterior wall, y up from the floor, z out from the OSB face.
// A box is [x0, x1, y0, y1, z0, z1]. Every part and fitting is placed where it ends up in the
// finished cupboard; the 3D tool moves it to the floor, or to the carcass lying on its back,
// for the steps before that. See projects/README.md for the file format.

import TEXT from "./fridge-cupboard.text.js";

// ---------------- the parts (from the cut list) ----------------
const G = {
  S1: [50, 68, 100, 2400, 0, 610], S2: [644, 662, 100, 2400, 0, 610], S3: [1272, 1290, 100, 2400, 0, 610],
  BL: [68, 644, 100, 118, 0, 610], FL: [68, 644, 1578, 1596, 0, 610], TL: [68, 644, 2382, 2400, 0, 610],
  BR: [662, 1272, 100, 118, 50, 610], FR: [662, 1272, 1578, 1596, 50, 610], TR: [662, 1272, 2382, 2400, 50, 610],
  AC: [662, 1272, 1596, 2382, 50, 68],
  L1: [69, 643, 1988, 2006, 10, 600], L2: [663, 1271, 2004, 2022, 10, 530],
  D1: [53, 650, 103, 1575, 610, 628], D2: [656, 1287, 103, 1575, 610, 628],
  D3: [53, 650, 1581, 2397, 610, 628], D4: [656, 1287, 1581, 2397, 610, 628],
  F: [0, 50, 0, 2445, 610, 628], P: [50, 1290, 0, 100, 560, 578], V: [50, 1290, 2400, 2450, 592, 610]
};
const DOOR_TAPE = ["x-", "x+", "y-", "y+"];
const parts = [
  { id: "S1", name: "Side · exterior-wall side", box: G.S1, tape: ["z+"], up: "x+" },
  { id: "S2", name: "Middle side", box: G.S2, tape: ["z+"], up: "x-" },
  { id: "S3", name: "Side · dryer side", box: G.S3, tape: ["z+"], up: "x-" },
  { id: "BL", name: "Bottom · storage column", box: G.BL, tape: ["z+"] },
  { id: "FL", name: "Fixed shelf · storage column", box: G.FL, tape: ["z+"] },
  { id: "TL", name: "Top · storage column", box: G.TL, tape: ["z+"] },
  { id: "BR", name: "Bottom · fridge column", box: G.BR, tape: ["z+"] },
  { id: "FR", name: "Fridge shelf", box: G.FR, tape: ["z+"] },
  { id: "TR", name: "Top · fridge column", box: G.TR, tape: ["z+"] },
  { id: "AC", name: "Air channel panel (behind the top cupboard)", box: G.AC, up: "z+" },
  { id: "L1", name: "Loose shelf · left", box: G.L1, tape: ["z+"] },
  { id: "L2", name: "Loose shelf · right", box: G.L2, tape: ["z+"] },
  { id: "D1", name: "Door · storage, lower", box: G.D1, tape: DOOR_TAPE, up: "z-", hinge: "left" },
  { id: "D2", name: "Door · fridge", box: G.D2, tape: DOOR_TAPE, up: "z-", hinge: "right" },
  { id: "D3", name: "Door · top left", box: G.D3, tape: DOOR_TAPE, up: "z-", hinge: "left" },
  { id: "D4", name: "Door · top right", box: G.D4, tape: DOOR_TAPE, up: "z-", hinge: "right" },
  { id: "F", name: "Filler strip (to the exterior wall)", box: G.F, tape: ["x+"], up: "z+" },
  { id: "P", name: "Plinth", box: G.P, up: "z+" },
  { id: "V", name: "Vent strip (to the ceiling)", box: G.V, up: "z+" }
];

// ---------------- fittings ----------------
const items = [];
const add = o => items.push(o);

// Confirmat 7 × 50: drilled from a side's face into a panel's edge. Pencil mark in step 3.
const conf = (on, step, x, dir, ys, zs) => ys.forEach(y => zs.forEach(z => add({ type: "confirmat", on, step, mark: 3, at: [x, y, z], dir })));
const LROW = [109, 1587, 2391], DEEP = [560, 305, 50];            // into BL / FL / TL, 50/305/560 back from the front
const RROW = [109, 2391], RDEEP = [560, 330, 100];                // into BR / TR, 50/280/510 back
const ACROW = [1696, 1989, 2282];                                 // into AC, 59 from the wall
conf("S2", 7, 644, "+x", RROW, RDEEP); conf("S2", 7, 644, "+x", ACROW, [59]);
conf("S3", 7, 1290, "-x", RROW, RDEEP); conf("S3", 7, 1290, "-x", ACROW, [59]);
conf("S2", 8, 662, "-x", [1587], DEEP);
conf("S1", 9, 50, "+x", LROW, DEEP);
// white caps on the heads you can see when the doors are open
[[644, RROW, RDEEP, "-x"], [644, ACROW, [59], "-x"], [662, [1587], DEEP, "+x"], [1290, [2391], RDEEP, "+x"], [1290, ACROW, [59], "+x"]]
  .forEach(([x, ys, zs, dir]) => ys.forEach(y => zs.forEach(z => add({ type: "cap", on: x < 1000 ? "S2" : "S3", step: 20, at: [x, y, z], dir }))));

// Shelf-pin holes, 5 mm × 10 deep: 12 per row, every 32. Fridge-side faces start 16 higher.
const pinRows = (on, x, into, y0, zs) => { for (let k = 0; k < 12; k++) zs.forEach(z => add({ type: "hole", on, step: 4, at: [x, y0 + 32 * k, z], dir: into, d: 5, depth: 10 })); };
pinRows("S1", 68, "-x", 1828, [510, 80]); pinRows("S2", 644, "+x", 1828, [510, 80]);
pinRows("S2", 662, "-x", 1844, [510, 140]); pinRows("S3", 1272, "+x", 1844, [510, 140]);
// shelf pins in the 6th hole of each row
[["S1", 68, "+x", 1988, [510, 80]], ["S2", 644, "-x", 1988, [510, 80]], ["S2", 662, "+x", 2004, [510, 140]], ["S3", 1272, "-x", 2004, [510, 140]]]
  .forEach(([on, x, dir, y, zs]) => zs.forEach(z => add({ type: "pin", on, step: 16, at: [x, y - 3, z], dir })));

// Hinges: mounting plates on S1 and S3, cups 22.5 in from the hinge edge, 100 from the door ends.
const HY = { D1: [203, 839, 1475], D2: [203, 839, 1475], D3: [1681, 2297], D4: [1681, 2297] };
[["S1", 68, 1], ["S3", 1272, -1]].forEach(([on, x, s]) => [203, 839, 1475, 1681, 2297].forEach(y => {
  const xa = s > 0 ? x : x - 10;
  add({ type: "box", on, step: 4, b: [xa, xa + 10, y - 7, y + 7, 549, 597], c: "steel", tip: "hinge mounting plate" });
}));
Object.entries(HY).forEach(([on, ys]) => {
  const left = on === "D1" || on === "D3";
  const cx = left ? 75.5 : 1264.5, face = left ? 78 : 1262;           // plate's outer face on the side
  ys.forEach(y => {
    add({ type: "cyl", on, step: 5, at: [cx, y, 610], dir: "-z", r: 18, len: 2, c: "steel", tip: "hinge cup, Ø35" });
    const ax = left ? [face, face + 12] : [face - 12, face];
    add({ type: "box", on, step: 5, b: [ax[0], ax[1], y - 8, y + 8, 549, 600], c: "steel", tip: "hinge arm" });
    add({ type: "box", on, step: 5, b: [Math.min(cx, face) - 8, Math.max(cx, face) + 8, y - 8, y + 8, 598, 608], c: "steel", tip: "hinge" });
  });
});

// Handle holes (5 mm, through) and handles: 40 in from the handle edge.
const HH = { D1: [610, [1100, 1420]], D2: [696, [1100, 1420]], D3: [610, [1620, 1780]], D4: [696, [1620, 1780]] };
Object.entries(HH).forEach(([on, [x, ys]]) => {
  ys.forEach(y => add({ type: "hole", on, step: 6, at: [x, y, 628], dir: "-z", d: 5, depth: 18 }));
  ys.forEach(y => add({ type: "cyl", on, step: 17, at: [x, y, 628], dir: "+z", r: 5, len: 30, c: "dark", tip: "handle" }));
  add({ type: "cyl", on, step: 17, at: [x, ys[0] - 30, 664], dir: "+y", r: 6, len: ys[1] - ys[0] + 60, c: "dark", tip: "handle" });
});

// Corner brackets: two 2 mm plates, legs 40 long, 20 wide. corner = where the two surfaces meet;
// n1/n2 = the way each surface faces (away from its board).
const AX = { x: 0, y: 1, z: 2 };
function bracket(step, corner, n1, n2, tip, on) {
  const a1 = AX[n1[1]], s1 = n1[0] === "+" ? 1 : -1, a2 = AX[n2[1]], s2 = n2[0] === "+" ? 1 : -1;
  const w = 3 - a1 - a2, L = 40, t = 2;
  const span = (c, s, len) => s > 0 ? [c, c + len] : [c - len, c];
  const mk = (aT, sT, aL, sL) => {
    const b = [0, 0, 0, 0, 0, 0];
    [[aT, span(corner[aT], sT, t)], [aL, span(corner[aL], sL, L)], [w, [corner[w] - 10, corner[w] + 10]]]
      .forEach(([a, r]) => { b[2 * a] = r[0]; b[2 * a + 1] = r[1]; });
    return b;
  };
  add({ type: "box", step, on, b: mk(a1, s1, a2, s2), c: "steel", tip });   // on surface 1, reaching along n2
  add({ type: "box", step, on, b: mk(a2, s2, a1, s1), c: "steel", tip });   // on surface 2, reaching along n1
}
[510, 110].forEach(z => { bracket(9, [644, 118, z], "-x", "+y", "bracket BL–S2"); bracket(9, [644, 2382, z], "-x", "-y", "bracket TL–S2"); });
[400, 2000].forEach(y => bracket(14, [50, y, 610], "-x", "-z", "bracket for the filler"));
[1190, 1820].forEach(y => { bracket(15, [68, y, 0], "+x", "+z", "wall bracket"); bracket(15, [644, y, 0], "-x", "+z", "wall bracket"); });
[300, 1190].forEach(y => bracket(15, [1272, y, 0], "-x", "+z", "wall bracket"));
[550, 110].forEach(z => { bracket(16, [662, 1578, z], "+x", "-y", "bracket under FR"); bracket(16, [1272, 1578, z], "-x", "-y", "bracket under FR"); });

// Temporary bracing plates across the back (offcuts), on in step 10, off in step 14.
[[50, 650, 150, 350], [50, 650, 2150, 2350], [650, 1290, 500, 700], [650, 1290, 1900, 2100]]
  .forEach(([x0, x1, y0, y1]) => add({ type: "box", step: 10, until: 14, b: [x0, x1, y0, y1, -18, 0], c: "timber", tip: "temporary bracing plate (offcut)" }));

// Legs: plates in step 11, legs pushed in after it stands (step 13).
[80, 653, 1260].forEach(x => [80, 530].forEach(z => {
  add({ type: "cyl", step: 11, at: [x, 100, z], dir: "-y", r: 35, len: 6, c: "dark", tip: "leg mounting plate" });
  add({ type: "cyl", step: 13, at: [x, 6, z], dir: "+y", r: 22, len: 88, c: "dark", tip: "adjustable leg" });
  add({ type: "cyl", step: 13, at: [x, 0, z], dir: "+y", r: 30, len: 6, c: "dark", tip: "leg foot" });
}));

// Plinth: 3 clips, grille hole centred 917 from P's left end. Grille size is a guess.
[80, 653, 1260].forEach(x => add({ type: "box", on: "P", step: 18, b: [x - 15, x + 15, 30, 70, 540, 560], c: "dark", tip: "plinth clip" }));
add({ type: "box", on: "P", step: 18, b: [847, 1087, 25, 75, 578, 581], c: "dark", tip: "vent grille (size is a guess)" });
// Vent strip: grille ≤ 40 high, 3 screws 4 × 30 up through TL and TR.
add({ type: "box", on: "V", step: 19, b: [847, 1087, 2405, 2445, 610, 613], c: "dark", tip: "vent grille (size is a guess)" });
[200, 610, 1240].forEach(x => add({ type: "cyl", on: "V", step: 19, at: [x, 2382, 601], dir: "+y", r: 2, len: 30, c: "fix", tip: "screw 4 × 30" }));

// ---------------- the room around it ----------------
const room = {
  walls: [
    { name: "OSB wall (painted)", plane: "z", at: 0, span: [0, 2605, 0, 2465], c: "osb" },
    { name: "Exterior wall", plane: "x", at: 0, span: [0, 3400, 0, 2465], c: "brick" }
  ],
  ceiling: { y: 2450, span: [0, 2605, 0, 3400], label: "ceiling · lowest point 2450" },
  context: [
    { name: "Dryer", box: [1300, 1900, 0, 850, 0, 600] },
    { name: "Washer", box: [1905, 2505, 0, 850, 0, 600] },
    { name: "Fridge", box: [692, 1242, 118, 1568, 40, 600], step: 20 }
  ]
};

// ---------------- the build, step by step ----------------
// pose: where the carcass is. lying = on its back on blankets, top end towards the wall;
// floor = standing out in the room on its bottom edges; legs = on its legs out in the room; final = against the wall.
const poses = {
  pivot: [0, 100, 0],               // the back bottom edge it tilts on
  lying: { rot: -90, at: [0, -100, 2400] },
  floor: { rot: 0, at: [0, -100, 2400] },
  legs: { rot: 0, at: [0, 0, 2400] },
  final: { rot: 0, at: [0, 0, 0] }
};
const TOP = [0.25, 1, 0.55], FL_ = [-0.62, 0.55, 1], FR_ = [0.62, 0.5, 1], LYING = [-0.55, 1, 0.75];
const scene = [
  /* 1 */ { pose: "lying", view: [0.2, 1, 0.75], note: [[3000, 0, 1500, "work floor: positions are only a suggestion"]] },
  /* 2 */ { view: TOP, focus: ["S1", "S2", "S3", "D1", "D2"], note: [[3000, 0, 1500, "blue = edge tape"]] },
  /* 3 */ { view: TOP, focus: ["S1", "S2", "S3"], flip: { S1: "x-", S3: "x+", S2: "x-" },
            dims: [{ on: "S1", a: [50, 100, 610], b: [50, 1587, 610], off: [0, 0, 120] }, { on: "S1", a: [50, 100, 610], b: [50, 2391, 610], off: [0, 0, 240] },
                   { on: "S1", a: [50, 100, 610], b: [50, 109, 610], off: [0, 0, 120], text: "9" },
                   { on: "S1", a: [50, 100, 610], b: [50, 100, 560], off: [0, -120, 0] }, { on: "S1", a: [50, 100, 610], b: [50, 100, 305], off: [0, -220, 0] }, { on: "S1", a: [50, 100, 610], b: [50, 100, 50], off: [0, -320, 0] },
                   { on: "S3", a: [1290, 100, 610], b: [1290, 100, 560], off: [0, -120, 0] }, { on: "S3", a: [1290, 100, 610], b: [1290, 100, 330], off: [0, -220, 0] }, { on: "S3", a: [1290, 100, 610], b: [1290, 100, 100], off: [0, -320, 0] }],
            note: [[2400, 0, 1300, "S1 and S3 outside faces up, S2 left face up"]] },
  /* 4 */ { view: TOP, focus: ["S1", "S2", "S3"], flip: { S1: "x+", S3: "x-", S2: "x-" },
            dims: [{ on: "S1", a: [68, 100, 610], b: [68, 1828, 610], off: [0, 0, 120], text: "1728" }, { on: "S1", a: [68, 1828, 610], b: [68, 1860, 610], off: [0, 0, 60], text: "32" },
                   { on: "S1", a: [68, 1828, 610], b: [68, 1828, 510], off: [0, -1900, 0] }, { on: "S1", a: [68, 1828, 610], b: [68, 1828, 80], off: [0, -2000, 0] },
                   { on: "S3", a: [1272, 100, 610], b: [1272, 203, 610], off: [0, 0, 120] }, { on: "S3", a: [1272, 100, 610], b: [1272, 839, 610], off: [0, 0, 220] },
                   { on: "S3", a: [1272, 100, 610], b: [1272, 1475, 610], off: [0, 0, 320] }, { on: "S3", a: [1272, 100, 610], b: [1272, 1681, 610], off: [0, 0, 420] },
                   { on: "S3", a: [1272, 100, 610], b: [1272, 2297, 610], off: [0, 0, 520] }, { on: "S3", a: [1272, 2297, 610], b: [1272, 2297, 573], off: [0, 120, 0] }] },
  /* 5 */ { view: TOP, focus: ["D1", "D2", "D3", "D4"],
            dims: [{ on: "D1", a: [53, 203, 610], b: [75.5, 203, 610], off: [0, -60, 0] }, { on: "D1", a: [75.5, 103, 610], b: [75.5, 203, 610], off: [-120, 0, 0] },
                   { on: "D1", a: [75.5, 103, 610], b: [75.5, 839, 610], off: [-200, 0, 0] }, { on: "D1", a: [75.5, 1475, 610], b: [75.5, 1575, 610], off: [-120, 0, 0] },
                   { on: "D3", a: [75.5, 1581, 610], b: [75.5, 1681, 610], off: [-120, 0, 0] }, { on: "D3", a: [75.5, 2297, 610], b: [75.5, 2397, 610], off: [-120, 0, 0] }] },
  /* 6 */ { view: TOP, focus: ["D1", "D2", "D3", "D4"], flip: { D1: "z+", D2: "z+", D3: "z+", D4: "z+" },
            dims: [{ on: "D1", a: [650, 1100, 628], b: [610, 1100, 628], off: [0, -80, 0] }, { on: "D1", a: [610, 103, 628], b: [610, 1100, 628], off: [-120, 0, 0] },
                   { on: "D1", a: [610, 103, 628], b: [610, 1420, 628], off: [-220, 0, 0] }, { on: "D3", a: [610, 1581, 628], b: [610, 1620, 628], off: [-120, 0, 0] },
                   { on: "D3", a: [610, 1581, 628], b: [610, 1780, 628], off: [-220, 0, 0] }] },
  /* 7 */ { pose: "lying", view: LYING, build: ["S2", "S3", "BR", "TR", "AC"],
            dims: [{ a: [662, 118, 610], b: [1272, 118, 610], off: [0, -150, 0] }, { a: [1272, 1596, 0], b: [1272, 1596, 50], off: [0, 0, 0], text: "50 air gap" }],
            note: [[680, 0, 2650, "bottom end"], [680, 0, -150, "top end, towards the wall"]] },
  /* 8 */ { view: LYING, build: ["FL"], dims: [{ a: [662, 100, 610], b: [662, 1596, 610], off: [0, 0, 120] }] },
  /* 9 */ { view: LYING, build: ["BL", "TL", "S1"],
            dims: [{ a: [68, 118, 610], b: [644, 118, 610], off: [0, -150, 0] }, { a: [644, 118, 610], b: [644, 118, 510], off: [0, 0, 0], text: "100" }, { a: [644, 118, 610], b: [644, 118, 110], off: [0, 0, 0], text: "500" }] },
  /* 10 */ { view: [-0.4, 1, 0.3], focus: ["S1", "S3"],
            dims: [{ a: [50, 100, 610], b: [1290, 2400, 610], off: [0, 0, 0] }, { a: [1290, 100, 610], b: [50, 2400, 610], off: [0, 0, 0] }] },
  /* 11 */ { view: [-0.5, 0.6, 1], focus: ["BL", "BR"],
            dims: [{ a: [50, 100, 610], b: [80, 100, 610], off: [0, 0, 120] }, { a: [80, 100, 610], b: [80, 100, 530], off: [-150, 0, 0] }, { a: [80, 100, 0], b: [80, 100, 80], off: [-150, 0, 0] }] },
  /* 12 */ { pose: "floor", duration: 3200, view: [-1, 0.3, 0.12], focusBox: [0, 1300, 0, 2600, -200, 3100], ceiling: true,
            arcs: [{ x: 1290, c: [0, 2400], r: 2380, a: [75, 166], text: "2380 without legs: clears" }, { x: 1290, c: [0, 2400], r: 2458, a: [76, 104], text: "2458 with legs: hits", bad: true }] },
  /* 13 */ { pose: "legs", view: FL_, focus: ["BL", "BR", "S1", "S3"], dims: [{ a: [1290, 0, 610], b: [1290, 100, 610], off: [0, 0, 120] }] },
  /* 14 */ { pose: "final", duration: 2200, view: FL_, build: ["F"], focusBox: [-100, 1400, 0, 2450, 0, 3100],
            dims: [{ a: [25, 0, 628], b: [25, 400, 628], off: [0, 0, 120] }, { a: [25, 0, 628], b: [25, 2000, 628], off: [0, 0, 240] }] },
  /* 15 */ { view: [0.3, 0.45, 1], focus: ["S1", "S2", "S3"],
            dims: [{ a: [68, 0, 0], b: [68, 1190, 0], off: [0, 0, 300] }, { a: [68, 0, 0], b: [68, 1820, 0], off: [0, 0, 420] },
                   { a: [1272, 0, 0], b: [1272, 300, 0], off: [0, 0, 300] }, { a: [1272, 0, 0], b: [1272, 1190, 0], off: [0, 0, 420] }] },
  /* 16 */ { view: FR_, build: ["FR", "L1", "L2"],
            dims: [{ a: [662, 100, 610], b: [662, 1578, 610], off: [0, 0, 150] }, { a: [1272, 1587, 0], b: [1272, 1587, 50], off: [0, 0, 0], text: "50" },
                   { a: [662, 1578, 610], b: [662, 1578, 550], off: [0, -60, 0], text: "60" }, { a: [662, 1578, 610], b: [662, 1578, 110], off: [0, -140, 0], text: "500" }] },
  /* 17 */ { view: [0.15, 0.25, 1], build: ["D1", "D2", "D3", "D4"],
            dims: [{ a: [650, 800, 628], b: [656, 800, 628], off: [0, 0, 0], text: "6" }, { a: [300, 1575, 628], b: [300, 1581, 628], off: [0, 0, 0], text: "6" },
                   { a: [300, 2397, 628], b: [300, 2400, 628], off: [0, 0, 0], text: "3" }, { a: [50, 1200, 628], b: [53, 1200, 628], off: [0, 0, 0], text: "3" }] },
  /* 18 */ { view: [0.3, 0.35, 1], build: ["P"],
            dims: [{ a: [50, 100, 578], b: [967, 100, 578], off: [0, 120, 0] }, { a: [1290, 50, 578], b: [1290, 50, 628], off: [100, 0, 0] }] },
  /* 19 */ { view: [0.3, 0.1, 1], build: ["V"], ceiling: true,
            dims: [{ a: [50, 2450, 610], b: [200, 2450, 610], off: [0, 80, 0] }, { a: [50, 2450, 610], b: [610, 2450, 610], off: [0, 160, 0] }, { a: [50, 2450, 610], b: [1240, 2450, 610], off: [0, 240, 0] }] },
  /* 20 */ { view: FR_, focus: ["S1", "S3", "V", "P"],
            dims: [{ a: [967, 1000, 0], b: [967, 1000, 40], off: [0, 0, 0], text: "40" }, { a: [967, 1000, 600], b: [967, 1000, 610], off: [0, 0, 0], text: "10" }] }
];

export default {
  id: "fridge-cupboard",
  title: "Fridge cupboard",
  place: "Bijkeuken · laundry corner",
  guide: "cupboard-build.html",
  plan: "cupboard.html",
  storeKey: "kastbouw:done",          // shared with the written guide, so "done" ticks show in both
  tapeStep: 2,
  layout: { origin: [1500, 900], width: 4800, gap: 120 },
  person: [2950, 500],
  parts, items, room, poses,
  phases: {
    A: "Prepare the parts",
    B: "Build the carcass (lying on its back)",
    C: "Stand it up and fix it",
    D: "Fit it out"
  },
  steps: TEXT.map((t, i) => Object.assign({}, t, scene[i]))
};
