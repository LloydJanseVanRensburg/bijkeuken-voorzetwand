// Tests for the Workshop: real scale and exact cuts. No packages needed:
//   node tests/run.mjs
// Checks the cutting maths on thousands of random layouts, then the fridge cupboard design against its
// written plan (cupboard.html): every cut size, every height, every gap, and where the hardware lands.

import fs from "node:fs";
import { packSheets, packBars, cutOrder, cutSize, treeLeaves } from "../workshop/cutting.js";
import { hardwareOf } from "../workshop/hardware.js";
import { toProject, sizeOf } from "../workshop/to-project.js";
import { roomShell, placeProblem, wallPoint } from "../workshop/room.js";

const root = new URL("../", import.meta.url);
let pass = 0, fail = 0;
const failures = [];
function check(ok, what) { if (ok) pass++; else { fail++; if (failures.length < 40) failures.push(what); } }
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const r1 = v => Math.round(v * 10) / 10;

// a small seeded random, so a failure can be repeated
let seed = 20261218;
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; };
const ri = (a, b) => Math.floor(a + rnd() * (b - a + 1));

// ---------------- the checks every sheet layout must pass ----------------
function checkSheets(label, s, pcs, cfg, res) {
  const { kerf, trim, rotate } = cfg;
  const placed = res.sheets.flatMap(sh => sh.parts.map(p => p.it));
  // every piece exactly once, placed or reported too big
  check(placed.length + res.tooBig.length === pcs.length, `${label}: ${pcs.length} pieces in, ${placed.length} placed + ${res.tooBig.length} too big`);
  check(new Set([...placed, ...res.tooBig]).size === pcs.length, `${label}: a piece placed twice`);
  // too big really means too big
  res.tooBig.forEach(it => {
    const [L, W] = cutSize(it), u = [s.l - 2 * trim, s.w - 2 * trim];
    check(!(L <= u[0] && W <= u[1]) && !(rotate && W <= u[0] && L <= u[1]), `${label}: ${it.name} ${L}×${W} called too big for ${u[0]}×${u[1]}`);
  });
  res.sheets.forEach((sh, si) => {
    sh.parts.forEach(p => {
      const [L, W] = cutSize(p.it);
      // the exact size, the right way round
      const same = near(p.w, L) && near(p.h, W), turned = near(p.w, W) && near(p.h, L);
      check(same || (rotate && turned), `${label} sheet ${si + 1}: ${p.it.name} drawn ${p.w}×${p.h}, cut size ${L}×${W}`);
      check(p.rot === (!same || (same && turned && p.rot)), `${label}: ${p.it.name} rot flag`);
      if (!rotate) check(!p.rot, `${label}: ${p.it.name} turned though turning is off`);
      // on the usable part of the sheet
      check(p.x >= trim - 1e-6 && p.y >= trim - 1e-6 && p.x + p.w <= s.l - trim + 1e-6 && p.y + p.h <= s.w - trim + 1e-6, `${label} sheet ${si + 1}: ${p.it.name} off the sheet at ${p.x},${p.y}`);
    });
    // no two pieces overlap, and there's a saw cut between any two
    for (let i = 0; i < sh.parts.length; i++) for (let j = i + 1; j < sh.parts.length; j++) {
      const a = sh.parts[i], b = sh.parts[j];
      const gx = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)), gy = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));
      check(gx >= kerf - 1e-6 || gy >= kerf - 1e-6, `${label} sheet ${si + 1}: ${a.it.name} and ${b.it.name} closer than the saw cut (${r1(gx)}, ${r1(gy)})`);
    }
    // the cut tree: every cut runs right across what it cuts, a kerf wide, and its leaves are exactly the pieces
    const leaves = treeLeaves(sh);
    check(leaves.length === sh.parts.length && sh.parts.every(p => leaves.some(n => n.piece === p.it && near(n.x, p.x) && near(n.y, p.y) && near(n.w, p.w) && near(n.h, p.h))),
      `${label} sheet ${si + 1}: the saw cuts don't end in exactly the drawn pieces`);
    const walk = N => {
      if (!N.cut) return;
      const { axis, at, a, b } = N.cut, pos = axis === "x" ? "x" : "y", size = axis === "x" ? "w" : "h", o = axis === "x" ? "y" : "x", os = axis === "x" ? "h" : "w";
      check(at > N[pos] + 1e-6 && at < N[pos] + N[size] + 1e-6, `${label}: a cut outside the part it cuts`);
      check(near(a[pos], N[pos]) && near(a[pos] + a[size], at) && near(b[pos], at + kerf) && near(b[pos] + b[size], N[pos] + N[size]), `${label}: a cut that isn't one kerf wide`);
      check(near(a[o], N[o]) && near(a[os], N[os]) && near(b[o], N[o]) && near(b[os], N[os]), `${label}: a cut that doesn't run right across`);
      walk(a); walk(b);
    };
    walk(sh.tree);
    check(near(sh.tree.x, trim) && near(sh.tree.w, s.l - 2 * trim) && near(sh.tree.h, s.w - 2 * trim), `${label}: cut tree doesn't start from the trimmed sheet`);
    const cuts = cutOrder(s, sh, cfg);
    check(cuts.every(c => c.trim || (c.at > 0 && c.keep.every(v => v > 0))), `${label} sheet ${si + 1}: a cut at 0 or an empty part`);
    check(cuts.filter(c => c.piece).length + cuts.filter(c => c.restPiece).length + (sh.parts.length === 1 && !sh.tree.cut ? 1 : 0) >= sh.parts.length, `${label} sheet ${si + 1}: the cut order doesn't free every piece`);
  });
}
function checkBars(label, s, pcs, cfg, res) {
  const { kerf, trim } = cfg;
  const placed = res.bars.flatMap(b => b.parts.map(p => p.it));
  check(placed.length + res.tooBig.length === pcs.length && new Set([...placed, ...res.tooBig]).size === pcs.length, `${label}: pieces lost or doubled`);
  res.tooBig.forEach(it => check(cutSize(it)[0] > s.l - 2 * trim, `${label}: ${it.name} called too long`));
  res.bars.forEach((b, bi) => {
    b.parts.forEach(p => check(near(p.w, cutSize(p.it)[0]) && p.x >= trim - 1e-6 && p.x + p.w <= s.l - trim + 1e-6, `${label} plank ${bi + 1}: ${p.it.name} wrong length or off the plank`));
    const xs = b.parts.slice().sort((p, q) => p.x - q.x);
    for (let i = 1; i < xs.length; i++) check(xs[i].x - (xs[i - 1].x + xs[i - 1].w) >= kerf - 1e-6, `${label} plank ${bi + 1}: no saw cut between ${xs[i - 1].it.name} and ${xs[i].it.name}`);
  });
}

// ---------------- 1. cutting: exact cases ----------------
const sheet = { l: 2500, w: 1250, t: 18, kind: "sheet" };
const P = (name, L, W) => ({ name, dims: [L, W, 18] });
{
  // two pieces that exactly fill the width with one saw cut between them: one sheet
  const cfg = { kerf: 4, trim: 0, rotate: false }, pcs = [P("a", 2500, 623), P("b", 2500, 623)];
  const res = packSheets(sheet, pcs, cfg);
  check(res.sheets.length === 1, "623 + 4 + 623 = 1250 should fit one sheet");
  checkSheets("exact fill", sheet, pcs, cfg, res);
  // one mm more and they can't share a sheet
  const res2 = packSheets(sheet, [P("a", 2500, 624), P("b", 2500, 624)], cfg);
  check(res2.sheets.length === 2, "624 + 4 + 624 = 1252 must not fit one sheet");
  // a piece the size of the sheet, and one a mm too big
  check(packSheets(sheet, [P("full", 2500, 1250)], cfg).sheets.length === 1, "a full-sheet piece fits");
  check(packSheets(sheet, [P("big", 2501, 1250)], cfg).tooBig.length === 1, "2501 long is too big");
  // trim makes the usable sheet smaller
  check(packSheets(sheet, [P("full", 2500, 1250)], { ...cfg, trim: 5 }).tooBig.length === 1, "with 5 trim a full-size piece no longer fits");
  check(packSheets(sheet, [P("t", 2490, 1240)], { ...cfg, trim: 5 }).sheets.length === 1, "2490 × 1240 fits after trimming 5 off each edge");
  // turning: a tall piece only fits turned
  check(packSheets(sheet, [P("tall", 1200, 2400)], { ...cfg, rotate: false }).tooBig.length === 1, "1200 × 2400 with turning off is too big");
  const rt = packSheets(sheet, [P("tall", 1200, 2400)], { ...cfg, rotate: true });
  check(rt.sheets.length === 1 && rt.sheets[0].parts[0].rot, "1200 × 2400 fits turned");
  // cut sizes win over the fitted size
  const v = { name: "V", dims: [1240, 50, 18], cutDims: [1240, 80] };
  check(packSheets(sheet, [v], cfg).sheets[0].parts[0].h === 80, "a piece with cutDims is cut at its cut size");
  // the same input always gives the same layout
  const pcs3 = [P("a", 700, 300), P("b", 700, 300), P("c", 1500, 600), P("d", 400, 400)];
  check(JSON.stringify(packSheets(sheet, pcs3, cfg).sheets.map(s => s.parts.map(p => [p.it.name, p.x, p.y]))) === JSON.stringify(packSheets(sheet, pcs3, cfg).sheets.map(s => s.parts.map(p => [p.it.name, p.x, p.y]))), "packing is repeatable");
  // the cut order for a simple sheet
  const co = cutOrder(sheet, packSheets(sheet, [P("a", 2500, 610), P("b", 2500, 610)], cfg).sheets[0], cfg);
  check(co[0].along === "lengthwise" && co[0].at === 610 && co[0].piece === "a", `first cut is lengthwise at 610 (got ${co[0].along} at ${co[0].at})`);
  check(co.every(c => c.trim || c.of[0] > 0), "cut order has sizes");
  // planks
  const bar = { l: 3000, w: 94, t: 44, kind: "timber" };
  const bres = packBars(bar, [P("a", 1498, 94), P("b", 1498, 94)], { kerf: 4 });
  check(bres.bars.length === 1, "1498 + 4 + 1498 = 3000 fits one plank");
  check(packBars(bar, [P("a", 1499, 94), P("b", 1499, 94)], { kerf: 4 }).bars.length === 2, "1499 + 4 + 1499 doesn't fit one plank");
  check(packBars(bar, [P("a", 3000, 94)], { kerf: 4, trim: 5 }).tooBig.length === 1, "trimming the plank ends makes 3000 too long");
}

// ---------------- 2. cutting: random layouts ----------------
const RUNS = 3000;
for (let n = 0; n < RUNS; n++) {
  const s = { l: ri(800, 3100), w: ri(300, 1850), t: 18, kind: "sheet" };
  const cfg = { kerf: ri(0, 5), trim: rnd() < 0.3 ? ri(1, 15) : 0, rotate: rnd() < 0.6 };
  const k = ri(1, 30), pcs = [];
  for (let i = 0; i < k; i++) {
    const L = rnd() < 0.08 ? ri(s.l - 20, s.l + 40) : ri(20, s.l), W = rnd() < 0.08 ? ri(s.w - 20, s.w + 40) : ri(20, s.w);
    pcs.push({ name: `p${i}`, dims: [Math.max(L, W), Math.min(L, W), 18], ...(rnd() < 0.05 ? { cutDims: [Math.max(L, W), Math.min(L, W) + ri(1, 40)] } : {}) });
    if (rnd() < 0.3) pcs.push({ name: `p${i}b`, dims: pcs[pcs.length - 1].dims.slice() });      // same size twice
  }
  checkSheets(`random ${n}`, s, pcs, cfg, packSheets(s, pcs, cfg));
  const b = { l: ri(1000, 4000), w: 69, t: 44, kind: "timber" }, bc = { kerf: ri(0, 5), trim: rnd() < 0.3 ? ri(1, 20) : 0 };
  const bp = Array.from({ length: ri(1, 25) }, (_, i) => ({ name: `b${i}`, dims: [ri(10, b.l + 50), 69, 44] }));
  checkBars(`random plank ${n}`, b, bp, bc, packBars(b, bp, bc));
}

// ---------------- 3. the fridge cupboard against its plan ----------------
const D = JSON.parse(fs.readFileSync(new URL("designs/fridge-cupboard.workshop.json", root)));
const pieces = D.items.filter(i => i.kind === "piece");
const byName = Object.fromEntries(pieces.map(p => [p.name, p]));
const bounds = it => { const s = sizeOf(it); return [0, 1, 2].map(a => [it.pos[a], it.pos[a] + s[a]]); };

// every cut size in the plan's cut list (cupboard.html) is the size the Workshop cuts
const html = fs.readFileSync(new URL("cupboard.html", root), "utf8");
const rows = [...html.matchAll(/<tr><td class="code">([A-Z0-9]+)<\/td><td class="num mono">(\d+) × (\d+)<\/td><td class="num mono">(\d+)<\/td>/g)].map(m => ({ code: m[1], a: +m[2], b: +m[3], qty: +m[4] }));
check(rows.length >= 18, `read the plan's cut list (${rows.length} rows)`);
const notHere = new Set(["H"]);                                   // the hatch belongs to the worktop job
rows.forEach(r => {
  if (notHere.has(r.code)) return;
  const ps = pieces.filter(p => p.name === r.code || (r.code === "S" && /^S\d$/.test(p.name)));
  check(ps.length === r.qty, `plan: ${r.qty}× ${r.code}, design has ${ps.length}`);
  ps.forEach(p => {
    const c = cutSize(p).slice().sort((x, y) => y - x), want = [r.a, r.b].sort((x, y) => y - x);
    check(c[0] === want[0] && c[1] === want[1], `cut size of ${p.name}: plan ${want.join(" × ")}, Workshop ${c.join(" × ")}`);
    check(p.dims[2] === 18, `${p.name} is 18 thick`);
  });
});
check(pieces.every(p => rows.some(r => r.code === p.name || (r.code === "S" && /^S\d$/.test(p.name)))), "every piece in the design is on the plan's cut list");

// the plan's heights and widths (cupboard.html): plinth 0–100, bottom 100–118, shelf 1578–1596, top 2382–2400, 1290 wide
const yr = n => bounds(byName[n])[1], xr = n => bounds(byName[n])[0], zr = n => bounds(byName[n])[2];
check(yr("P")[0] === 0 && yr("P")[1] === 100, "plinth 0–100");
["BL", "BR"].forEach(n => check(yr(n)[0] === 100 && yr(n)[1] === 118, `${n} 100–118`));
["FL", "FR"].forEach(n => check(yr(n)[0] === 1578 && yr(n)[1] === 1596, `${n} 1578–1596`));
["TL", "TR"].forEach(n => check(yr(n)[0] === 2382 && yr(n)[1] === 2400, `${n} 2382–2400`));
check(yr("FR")[0] - yr("BR")[1] === 1460, "fridge niche 1460 high");
check(yr("TR")[0] - yr("FR")[1] === 786, "top cupboard inside 786");
check(xr("S1")[0] === 50 && xr("S3")[1] === 1290, "carcass from 50 to 1290 (1240 wide)");
check(xr("F")[0] === 0 && xr("F")[1] === 50, "filler 0–50 against the exterior wall");
["BR", "FR", "TR"].forEach(n => check(zr(n)[0] === 50, `${n} stops 50 short of the wall for air`));
check(zr("AC")[0] === 50, "AC 50 off the wall");
// doors: 3 from the carcass edges, 6 between them, flush in front of the carcass
const d = n => bounds(byName[n]);
check(d("D1")[0][0] - 50 === 3 && 1290 - d("D2")[0][1] === 3, "3 gap at the outside edges of the doors");
check(d("D2")[0][0] - d("D1")[0][1] === 6 && d("D4")[0][0] - d("D3")[0][1] === 6, "6 between the doors side by side");
check(d("D3")[1][0] - d("D1")[1][1] === 6, "6 between the lower and upper doors");
check(d("D1")[1][0] === 103 && d("D3")[1][1] === 2397, "doors 3 in from the carcass bottom and top");
["D1", "D2", "D3", "D4"].forEach(n => check(d(n)[2][0] === 610, `${n} hangs in front of the carcass (z 610)`));
// no two boards overlap
for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
  const a = bounds(pieces[i]), b = bounds(pieces[j]);
  check(![0, 1, 2].every(k => a[k][0] < b[k][1] - 0.5 && b[k][0] < a[k][1] - 0.5), `${pieces[i].name} overlaps ${pieces[j].name}`);
}
// buying: 4 sheets of spaanplaat and 1 meubelpaneel (cupboard.html shopping list), and the layouts are valid
["spaan-wit-18", "meubelpaneel-wit-18"].forEach((id, k) => {
  const s = D.stock.find(x => x.id === id), ps = pieces.filter(p => p.stock === id), cfg = { kerf: 4, trim: 0, rotate: false, ...D.cut };
  const res = packSheets(s, ps, cfg);
  check(res.sheets.length === [4, 1][k] && !res.tooBig.length, `${s.name}: buy ${[4, 1][k]} (got ${res.sheets.length})`);
  checkSheets(`fridge ${s.name}`, s, ps, cfg, res);
});

// ---------------- 4. real scale: the 3D page gets exactly the design's sizes ----------------
const proj = toProject(D);
proj.parts.forEach(p => {
  const it = pieces.find(i => i.name === p.id), b = bounds(it);
  check(JSON.stringify(p.box) === JSON.stringify(b.flat()), `3D box of ${p.id} = its place in the design`);
  const sz = [b[0][1] - b[0][0], b[1][1] - b[1][0], b[2][1] - b[2][0]].sort((x, y) => x - y), dm = it.dims.slice().sort((x, y) => x - y);
  check(JSON.stringify(sz) === JSON.stringify(dm), `${p.id}: size in the room = its cut size × thickness`);
});

// ---------------- 5. hardware lands where the plan says ----------------
const H = hardwareOf(D);
check(!H.problems.length, "no hardware problems: " + H.problems.join("; "));
const parts = H.parts;
check(parts["Confirmat 7 × 40"] === 30, "30 confirmats, 7 × 40");
check(parts["Hinge, cup Ø35, with mounting plate"] === 10, "10 hinges");
check(parts["Adjustable cabinet leg, 100 mm"] === 6, "6 legs (cupboard.html: 6 used)");
check(parts["Plinth clip"] === 3, "3 plinth clips");
check(parts["Corner bracket, small steel (~30 × 30)"] === 16, "16 corner brackets in the cupboard (24 bought: 6 more for the worktop, 2 spare)");
const cups = n => H.holes.filter(h => h.on === byName[n].id && h.what === "hinge cup");
check(JSON.stringify(cups("D1").map(h => h.at[1])) === "[203,839,1475]", "D1 hinges 100 from each end and in the middle");
check(cups("D1").every(h => near(h.at[0], 53 + 22.5)) && cups("D2").every(h => near(h.at[0], 1287 - 22.5)), "cups 22.5 in from the hinge edge");
const plates = H.holes.filter(h => h.what.startsWith("pilot for a hinge-plate"));
check(plates.every(h => h.at[2] === 610 - 37), "hinge plates 37 back from the front edge");
const pins = H.holes.filter(h => h.on === byName.S1.id && h.what === "shelf-pin hole").map(h => h.at[1]);
check(Math.min(...pins) === 100 + 1728 && pins.length === 24, "S1 shelf-pin rows start 1728 above the bottom of the side, 12 per row");
const legs = H.fittings.filter(f => f.tip === "adjustable leg").map(f => f.at[0] + "," + f.at[2]).sort();
check(JSON.stringify(legs) === JSON.stringify(["1260,530", "1260,80", "653,530", "653,80", "80,530", "80,80"]), "legs under each side, 80 and 530 from the wall");
const tapeM = Object.values(H.tape || {}).reduce((a, b) => a + b, 0) / 1000;
check(tapeM > 27 && tapeM < 31, `edge tape ${tapeM.toFixed(1)} m (plan: about 31 m with the hatch)`);

check(parts["Confirmat cover cap, white"] === 18 && parts["Shelf pin 5 mm"] === 8, "18 cover caps and 8 shelf pins");
check(Object.keys(parts).filter(k => k.startsWith("Vent grille")).length === 2, "2 vent grilles (cupboard.html: one for the plinth, one in the vent strip)");

// ---------------- 6. the 3D walkthrough: every step and fitting where the written guide has it ----------------
check(proj.steps.length === 20 && Object.keys(proj.phases).join("") === "ABCD", "20 steps in phases A–D");
check(proj.steps.filter(s => s.pose).map(s => s.pose).join(",") === "lying,lying,floor,legs,final", "the carcass is built lying down, tilted up, put on legs, then moved to the wall");
const at = (tip, step) => proj.items.filter(i => i.tip === tip && i.step === step).length;
check(at("hinge mounting plate", 4) === 10 && at("hinge cup, Ø35", 5) === 10, "hinge plates go on in step 4, cups in step 5");
check(at("leg mounting plate", 11) === 6 && at("adjustable leg", 13) === 6, "leg plates in step 11, legs in step 13");
check(at("wall bracket", 15) === 12 && at("plinth clip", 18) === 3, "wall brackets in step 15, plinth clips in step 18");
check(proj.items.filter(i => i.type === "cap" && i.step === 20).length === 18, "caps in step 20");
check(proj.items.filter(i => i.tip?.startsWith("temporary bracing") && i.step === 10 && i.until === 14).length === 4, "4 bracing plates on in step 10, off in step 14");
check(proj.items.filter(i => i.type === "confirmat" && i.mark === 3).length === 30, "every confirmat marked in step 3");
check(proj.storeKey === "kastbouw:done", "the done ticks are shared with the written guide");
check(proj.steps.every(s => s.title && s.do?.length), "every step has a title and instructions");

// ---------------- 7. the room: windows, doors, recesses and build-outs ----------------
{
  // a quad's area (4 corners in order, flat)
  const area = q => { const c = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], s = (u, v) => u.map((x, i) => x - v[i]);
    const a = c(s(q[1], q[0]), s(q[2], q[0])), b = c(s(q[2], q[0]), s(q[3], q[0])); return (Math.hypot(...a) + Math.hypot(...b)) / 2; };
  // random rooms: the main wall faces cover exactly the wall minus its holes, and never overlap a hole
  for (let n = 0; n < 300; n++) {
    const w = 1500 + Math.round(rnd() * 3000), d = 1500 + Math.round(rnd() * 3000), h = 2200 + Math.round(rnd() * 600);
    const slope = ["none", "x", "z"][n % 3], h1 = slope === "none" ? h : h + Math.round(rnd() * 400 - 200);
    const R = { w, d, h, slope, h1, walls: { back: true, left: true, right: true, front: true }, features: [] };
    const len = k => k === "back" || k === "front" ? w : d;
    for (let k = 0; k < 4; k++) {
      const wall = ["back", "left", "right", "front"][Math.floor(rnd() * 4)], L = len(wall);
      // holes on one wall don't overlap each other (as on a real wall)
      const a0 = Math.round(rnd() * (L - 400)), a1 = a0 + 100 + Math.round(rnd() * (L - a0 - 100)), y0 = rnd() < 0.4 ? 0 : Math.round(rnd() * 1000), y1 = y0 + 100 + Math.round(rnd() * (Math.min(h, h1) - y0 - 150));
      if (R.features.some(f => f.wall === wall && f.kind !== "buildout" && a0 < f.a[1] && f.a[0] < a1 && y0 < f.y[1] && f.y[0] < y1)) continue;
      R.features.push({ id: "f" + k, wall, kind: ["window", "door", "recess", "buildout"][Math.floor(rnd() * 4)], a: [a0, a1], y: [y0, y1], depth: 20 + Math.round(rnd() * 300), sill: { out: 30, t: 20 } });
    }
    const S = roomShell(R);
    ["back", "left", "right", "front"].forEach(wall => {
      const L = len(wall), top = a => { const p = wallPoint(R, wall, a, 0, 0); return slope === "x" ? h + (h1 - h) * p[0] / w : slope === "z" ? h + (h1 - h) * p[2] / d : h; };
      const holes = R.features.filter(f => f.wall === wall && f.kind !== "buildout").reduce((t, f) => t + (f.a[1] - f.a[0]) * (f.y[1] - f.y[0]), 0);
      const got = S.faces.filter(f => f.main && f.wall === wall).reduce((t, f) => t + area(f.quad), 0);
      check(Math.abs(got - (L * (top(0) + top(L)) / 2 - holes)) < 1, `room ${n}: the ${wall} wall's face is the wall minus its holes`);
    });
    check(S.boxes.filter(b => !b.solid).length === R.features.filter(f => f.kind !== "buildout").length, `room ${n}: one space per hole`);
  }
  // the bijkeuken: the open bay is 700 × 1180 and 147 deep, the hatch sits in it, the worktop clears the sill
  const W = JSON.parse(fs.readFileSync(new URL("designs/laundry-worktop.workshop.json", root)));
  const Rb = D.room, bay = Rb.features.find(f => f.id === "f-bay");
  check(bay.a[1] - bay.a[0] === 700 && bay.y[1] === 1180 && bay.depth === 147 && bay.a[1] === Rb.w, "open bay 700 × 1180 by the kitchen wall, 147 back to the old wall (wall.html)");
  check(JSON.stringify(W.room) === JSON.stringify(D.room), "the worktop design has the same room as the cupboard");
  const bnd = it => { const s = sizeOf(it); return [0, 1, 2].map(a => [it.pos[a], it.pos[a] + s[a]]); };
  const Sb = roomShell(W.room);
  W.items.concat(D.items).forEach(it => check(placeProblem(W.room, bnd(it), Sb) === "", `${it.name} stands inside the room (or in the bay)`));
  check(placeProblem(W.room, [[1000, 1100], [0, 100], [-20, 0]], Sb) !== "", "something behind the OSB outside the bay is flagged");
  const solid = Sb.boxes.filter(b => b.solid);
  W.items.concat(D.items).forEach(it => { const b = bnd(it); check(!solid.some(x => [0, 1, 2].every(k => b[k][0] < x.box[2 * k + 1] - 0.5 && x.box[2 * k] < b[k][1] - 0.5)), `${it.name} clear of the window sill`); });
  const wt = W.items.find(i => i.name === "WT"), wb = bnd(wt);
  check(wb[0][0] === 1290 && wb[0][1] === Rb.w && wb[1][1] === 918 && wb[2][1] === 650, "worktop 1290 → kitchen wall, top 918, 650 deep (cupboard.html)");
  const hb = bnd(W.items.find(i => i.name === "H"));
  check(hb[0][0] >= bay.a[0] && hb[0][1] <= bay.a[1] && hb[1][0] >= wb[1][1] && hb[1][1] <= bay.y[1] && hb[2][1] === 0, "hatch H inside the bay, over the worktop, flush with the OSB");
  const pw = toProject(W);
  check(pw.room.walls.some(x => x.glass) && pw.room.walls.some(x => x.name === "Open bay (back)"), "the 3D page gets the window glass and the back of the bay");
}

// ---------------- report ----------------
console.log(`${pass} checks passed, ${fail} failed (${RUNS} random sheet layouts and ${RUNS} random planks included).`);
if (fail) { console.log(failures.join("\n")); process.exit(1); }
