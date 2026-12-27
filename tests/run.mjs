// Tests for the Workshop: real scale and exact cuts. No packages needed:
//   node tests/run.mjs
// Checks the cutting maths on thousands of random layouts, then the fridge cupboard design against its
// written plan (cupboard.html): every cut size, every height, every gap, and where the hardware lands.

import fs from "node:fs";
import { packSheets, packBars, cutOrder, cutSize, treeLeaves, stockPieces } from "../workshop/cutting.js";
import { hardwareOf } from "../workshop/hardware.js";
import { toProject } from "../workshop/to-project.js";
import { sizeOf, boundsOf, r1 } from "../workshop/geom.js";
import { roomShell, placeProblem, solidsHit, normalizeRoom, wallsOf, covers, setWall, splitWall, removeCorner, settlePlan, PRESETS, ceilingAt, ceilingPolys, areaOf, planPoints, wallSolids, doorSwings, foldsOf, rectPlan } from "../workshop/room.js";
import { houseTemplate, houseShells, placeInHouse, ceilingOver, levelAt, levelsOf, roomsOf, roomsOn, settleHouse, addLevel, addRoom, removeRoom, wallThickness, slabsOf, roofFaces, outlineOf } from "../workshop/house.js";
import { CATALOGUE, newFurniture, turnFurniture, furnitureParts, stairPlan } from "../workshop/furniture.js";
import { walkWorld, walkStep } from "../workshop/walk.js";

const root = new URL("../", import.meta.url);
let pass = 0, fail = 0;
const failures = [];
function check(ok, what) { if (ok) pass++; else { fail++; if (failures.length < 40) failures.push(what); } }
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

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
check(rows.length === 30, `read the plan's cut list (${rows.length} rows)`);
rows.forEach(r => {
  const ps = pieces.filter(p => p.name === r.code);
  check(ps.length === r.qty, `plan: ${r.qty}× ${r.code}, design has ${ps.length}`);
  ps.forEach(p => {
    const c = cutSize(p).slice().sort((x, y) => y - x), want = [r.a, r.b].sort((x, y) => y - x);
    check(c[0] === want[0] && c[1] === want[1], `cut size of ${p.name}: plan ${want.join(" × ")}, Workshop ${c.join(" × ")}`);
    check(p.dims[2] === 18, `${p.name} is 18 thick`);
  });
});
check(pieces.every(p => rows.some(r => r.code === p.name)), "every piece in the design is on the plan's cut list");

// the plan's heights and widths (cupboard.html): plinth 0–97, tall boxes 100–1616, top boxes 1616–2400, 1290 wide
const d = n => bounds(byName[n]);
check(d("P")[1][0] === 0 && d("P")[1][1] === 97 && d("P")[0][0] === 0 && d("P")[0][1] === 1290, "plinth 0–97, 3 under the boxes, from the wall to the end of the boxes");
[["1", 50, 644, 100, 1616, 0], ["2", 644, 1290, 100, 1616, 50], ["3", 50, 644, 1616, 2400, 0], ["4", 644, 1290, 1616, 2400, 50]].forEach(([b, x0, x1, y0, y1, back]) => {
  const L = d(b + "L"), R = d(b + "R"), B = d(b + "B"), T = d(b + "T");
  check(L[0][0] === x0 && R[0][1] === x1 && [L, R].every(s => s[1][0] === y0 && s[1][1] === y1), `box ${b}: ${x0}–${x1} wide, ${y0}–${y1} high`);
  check(B[1][0] === y0 && T[1][1] === y1 && [B, T].every(s => s[0][0] === L[0][1] && s[0][1] === R[0][0] && s[2][0] === back && s[2][1] === 610), `box ${b}: bottom and top fit between the sides, ${back} off the wall`);
});
check(d("2T")[1][0] - d("2B")[1][1] === 1480 && d("2R")[0][0] - d("2L")[0][1] === 610, "fridge niche 610 × 1480");
check(d("AC")[2][0] === 50 && d("AC")[1][0] === d("4B")[1][1] && d("AC")[1][1] === d("4T")[1][0], "AC 50 off the wall, between 4B and 4T");
// the wall rails: between the sides, against the OSB, W1 and W3 right under the top, W2 on the bottom, and L1 clears W3 at every height
[["W1", "1", "T"], ["W2", "1", "B"], ["W3", "3", "T"]].forEach(([w, b, e]) => {
  const q = d(w), E = d(b + e);
  check(q[0][0] === d(b + "L")[0][1] && q[0][1] === d(b + "R")[0][0] && q[2][0] === 0 && q[2][1] === 18, `${w} fits between the sides of box ${b}, against the wall`);
  check(e === "T" ? q[1][1] === E[1][0] : q[1][0] === E[1][1], `${w} touches ${b + e}`);
  check(byName[w].dims[0] === cutSize(byName[b + e])[1], `${w} is exactly as long as ${b + e} is wide, so the box is square`);
});
check(d("L1")[2][0] >= d("W3")[2][1], "L1 passes in front of W3");
check(d("F1")[0][0] === 0 && d("F1")[0][1] === 50 && d("F2")[1][0] === d("F1")[1][1], "fillers 0–50 against the exterior wall, one on the other");
check(d("V")[0][1] === 644, "the ceiling strip leaves the gap over box 4 open for air");
// everything fits the car, and the store's saw takes every piece it has to cut (500 × 230 is its smallest)
pieces.forEach(p => { const c = cutSize(p), big = Math.max(...c), small = Math.min(...c); check(big <= 1516 && small <= 640, `${p.name} fits in the car`); if (D.stock.find(s => s.id === p.stock).saw !== false) check(big >= 500 && small >= 230, `${p.name} isn't too small for the store's saw`); });
// doors: 3 from the box edges, 6 between them, flush in front of the boxes
check(d("D1")[0][0] - 50 === 3 && 1290 - d("D2")[0][1] === 3, "3 gap at the outside edges of the doors");
check(d("D2")[0][0] - d("D1")[0][1] === 6 && d("D4")[0][0] - d("D3")[0][1] === 6, "6 between the doors side by side");
check(d("D3")[1][0] - d("D1")[1][1] === 6, "6 between the lower and upper doors");
check(d("D1")[1][0] === 103 && d("D3")[1][1] === 2397, "doors 3 in from the bottom and top");
["D1", "D2", "D3", "D4"].forEach(n => check(d(n)[2][0] === 610, `${n} hangs in front of the boxes (z 610)`));
// no two boards overlap
for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
  const a = bounds(pieces[i]), b = bounds(pieces[j]);
  check(![0, 1, 2].every(k => a[k][0] < b[k][1] - 0.5 && b[k][0] < a[k][1] - 0.5), `${pieces[i].name} overlaps ${pieces[j].name}`);
}
// the shopping list's prices add up to its total
{
  const list = html.slice(html.indexOf("Everything to buy"), html.indexOf(">Measured<")), eur = [...list.matchAll(/class="price">€([\d.]+)</g)].map(m => +m[1]), total = +list.match(/Total €([\d.]+)/)[1];
  check(eur.length === 22 && Math.abs(eur.reduce((a, b) => a + b, 0) - total) < 0.005, `shopping list: ${eur.length} articles, ${eur.reduce((a, b) => a + b, 0).toFixed(2)} against ${total}`);
}
// buying: 5 sheets of spaanplaat (cupboard.html shopping list); board S comes out of them and holds the narrow strips
["spaan-wit-18", "strook-wit-18"].forEach((id, k) => {
  const cfg = { kerf: 4, trim: 0, rotate: false, ...D.cut }, s = D.stock.find(x => x.id === id), ps = stockPieces(D, s, cfg), res = packSheets(s, ps, cfg);
  check(res.sheets.length === [5, 1][k] && !res.tooBig.length, `${s.name}: ${[5, 1][k]} (got ${res.sheets.length})`);
  checkSheets(`fridge ${s.name}`, s, ps, cfg, res);
  if (k) return;
  const S = ps.find(p => p.name === "S"), cuts = res.sheets.reduce((n, sh) => n + cutOrder(s, sh, cfg).length, 0);
  check(S && cutSize(S)[0] >= 500 && cutSize(S)[1] >= 230 && cutSize(S)[0] <= 1516, "board S is cut from the sheets, big enough for the store's saw and short enough for the car");
  check(cuts === 40 && html.includes("40 cuts in all") && html.includes(`€${((cuts - 10) * 0.5).toFixed(2)}</span><small>The first 10 cuts per customer are free`), `${cuts} saw cuts, priced on the plan`);
  check(res.sheets.some(sh => sh.free.some(f => f.w === 1304 && f.h === 520)), "the 1304 × 520 offcut for the braces and blocks is there");
});
// of two layouts the packing takes the one with fewer sheets, then fewer cuts
{
  const s = { l: 2500, w: 1250, t: 18 }, ps = Array.from({ length: 8 }, (_, i) => ({ name: "r" + i, dims: [610, 560, 18] })), cfg = { kerf: 4, trim: 0, rotate: false }, r = packSheets(s, ps, cfg);
  check(r.sheets.length === 1 && cutOrder(s, r.sheets[0], cfg).length === 10, "8 equal pieces in two rows: 2 long cuts and 4 across each row");
}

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
check(parts["Confirmat 7 × 40"] === 66, "66 confirmats, 7 × 40");
check(parts["Hinge, cup Ø35, with mounting plate"] === 11, "11 hinges");
check(parts["Adjustable cabinet leg, 100 mm"] === 10 && parts["Plinth clip"] === 5, "10 legs and 5 plinth clips");
check(parts["Corner bracket, small steel (40 × 40)"] === 7, "7 corner brackets: 4 for the fillers, 3 on 2R");
check(parts["Connector bolt M6 with sleeve (box to box)"] === 16, "16 connector bolts between the boxes");
check(parts["Screw 4 × 40 (rail to the wall)"] === 12 && parts["Screw 4 × 40 (ceiling strip)"] === 2, "12 screws through the rails into the OSB, 2 into V");
// the bolts: right through exactly two boards, 40 or more from every board edge, clear of every other hole
const shafts = H.fittings.filter(f => f.tip === "connector bolt M6");
check(shafts.length === 16, "16 bolt shafts");
shafts.forEach(f => {
  const k = "xyz".indexOf(f.dir[1]), a = f.at[k], e = a + (f.dir[0] === "+" ? f.len : -f.len), lo = Math.min(a, e), hi = Math.max(a, e), o = [0, 1, 2].filter(i => i !== k);
  const through = pieces.filter(p => { const b = bounds(p); return b[k][0] >= lo && b[k][1] <= hi && o.every(i => f.at[i] - b[i][0] >= 40 && b[i][1] - f.at[i] >= 40); });
  check(through.length === 2, `bolt at ${f.at}: goes through ${through.map(p => p.name).join(" and ")}, 40 or more from their edges`);
  check(!pieces.some(p => !through.includes(p) && bounds(p).every((r, i) => i === k ? r[0] < hi + 10 && r[1] > lo - 10 : r[0] < f.at[i] + 10 && r[1] > f.at[i] - 10)), `bolt at ${f.at}: nothing in the way of its head`);
  H.holes.filter(h => through.some(p => p.id === h.on)).forEach(h => {                          // both are straight along an axis: compare their boxes
    const m = "xyz".indexOf(h.dir[1]), h1 = h.at[m] + (h.dir[0] === "+" ? h.depth : -h.depth);
    const gap = i => { const A = i === k ? [lo, hi] : [f.at[i] - 4, f.at[i] + 4], Bh = i === m ? [Math.min(h.at[m], h1), Math.max(h.at[m], h1)] : [h.at[i] - h.d / 2, h.at[i] + h.d / 2]; return Math.max(A[0] - Bh[1], Bh[0] - A[1]); };
    check(Math.max(gap(0), gap(1), gap(2)) >= 8, `bolt at ${f.at}: 8 or more from the ${h.what.split(":")[0]} hole at ${h.at}`);
  });
});
check(parts["Confirmat cover cap, white"] === 15 && parts["Shelf pin 5 mm"] === 8, "15 cover caps and 8 shelf pins");
const cups = n => H.holes.filter(h => h.on === byName[n].id && h.what === "hinge cup");
check(JSON.stringify(cups("D1").map(h => h.at[1])) === "[203,858,1513]", "D1 hinges 100 from each end and in the middle");
check(["D1", "D3"].every(n => cups(n).every(h => near(h.at[0], 53 + 21.5))) && ["D2", "D4"].every(n => cups(n).every(h => near(h.at[0], 1287 - 21.5))), "cups 21.5 in from the hinge edge (Hettich Intermat leaflet)");
check(JSON.stringify(cups("D2").map(h => h.at[1])) === "[198,638,1078,1518]" && cups("D3").length === 2 && cups("D4").length === 2, "D2 has four hinges, D3 and D4 two each");
check(H.fittings.filter(f => f.tip === "hinge mounting plate").every(f => ["L1", "L2"].every(n => { const b = d(n); return !(f.b[0] < b[0][1] && f.b[1] > b[0][0] && f.b[2] < b[1][1] && f.b[3] > b[1][0] && f.b[4] < b[2][1] && f.b[5] > b[2][0]); })), "no hinge plate where a shelf sits");
check(H.holes.filter(h => h.what.startsWith("pilot for a hinge-plate")).every(h => h.at[2] === 610 - 37), "hinge plates 37 back from the front edge");
const grips = n => H.holes.filter(h => h.on === byName[n].id && h.what.startsWith("handle")).map(h => h.at[1] - d(n)[1][0]);
check(["D1", "D2"].every(n => JSON.stringify(grips(n)) === "[1000,1128]") && ["D3", "D4"].every(n => JSON.stringify(grips(n)) === "[39,167]"), "handle holes 128 apart, where the guide has them");
const pins = H.holes.filter(h => h.on === byName["3L"].id && h.what === "shelf-pin hole").map(h => h.at[1]);
check(Math.min(...pins) === 1616 + 216 && pins.length === 24, "3L's shelf-pin rows start 216 above the bottom of the side, 12 per row");
const legs = [...new Set(H.fittings.filter(f => f.tip === "adjustable leg").map(f => f.at[0]))].sort((a, b) => a - b);
check(JSON.stringify(legs) === "[80,604,684,967,1260]", "legs under both sides of each tall box, and in the middle under the fridge");
const tapeM = Object.values(H.tape || {}).reduce((a, b) => a + b, 0) / 1000;
check(tapeM > 34 && tapeM < 35, `edge tape ${tapeM.toFixed(1)} m (plan: about 35 m, 40 m bought)`);

// ---------------- 6. the 3D walkthrough: every step and fitting where the written guide has it ----------------
check(proj.steps.length === 18 && Object.keys(proj.phases).join("") === "ABCD", "18 steps in phases A–D");
const guide = fs.readFileSync(new URL("cupboard-build.html", root), "utf8");
D.steps.forEach((s, i) => check(guide.includes(`t: ${JSON.stringify(s.title)}`), `step ${i + 1} "${s.title}" is in the written guide`));
{ // the small drawings: every action is drawn, and the bit chart counts the holes the design has
  const n = (guide.match(/^\s+shot\(/gm) || []).length;
  check(n >= 107, `the guide draws every action (${n})`);
  const conf = parts["Confirmat 7 × 40"], hinges = parts["Hinge, cup Ø35, with mounting plate"];
  check(guide.includes(`["Ø7", "wood bit", "${conf} holes"`) && guide.includes(`["", "countersink", "${conf} holes"`), "the bit chart has the design's confirmat holes");
  check(guide.includes(`["Ø5", "wood bit", "${conf + 2 * hinges + 4 * 24 + 8} holes"`), "the bit chart has the design's 5 mm holes");
}
pieces.forEach(p => check(guide.includes(`"${p.name}": [${bounds(p).flat().join(", ")}]`), `${p.name} is drawn at its real place in the written guide`));
const at = (tip, step) => proj.items.filter(i => i.tip === tip && i.step === step).length;
check(at("hinge mounting plate", 4) === 11 && at("hinge cup, Ø35", 5) === 11, "hinge plates go on in step 4, cups in step 5");
check(at("adjustable leg", 10) === 10 && at("plinth clip", 16) === 5, "legs in step 10, plinth clips in step 16");
check(at("wall bracket", 12) === 6 && at("wall bracket", 13) === 0, "3 wall brackets on 2R in step 12");
check(at("screw 4 × 40 into the OSB", 12) === 8 && at("screw 4 × 40 into the OSB", 13) === 4, "the rails are screwed to the wall in steps 12 and 13");
check(at("connector bolt M6", 12) === 4 && at("connector bolt M6", 13) === 12, "the boxes are bolted together in steps 12 and 13");
check(proj.items.filter(i => i.tip?.startsWith("temporary bracing") && i.step === 9 && i.until === 12).length === 2, "2 offcuts on box 2 in step 9, off in step 12");
check(proj.items.filter(i => i.type === "confirmat" && i.mark === 4).length === 66, "every confirmat marked in step 4");
check(proj.storeKey === "kastbouw4:done" && guide.includes('"kastbouw4:"'), "the done ticks are shared with the written guide");
check(proj.steps.every(s => s.title && s.do?.length), "every step has a title and instructions");

// ---------------- 7. the room: windows, doors, recesses and build-outs ----------------
{
  // a quad's area (4 corners in order, flat)
  const area = q => { const c = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], s = (u, v) => u.map((x, i) => x - v[i]);
    const a = c(s(q[1], q[0]), s(q[2], q[0])), b = c(s(q[2], q[0]), s(q[3], q[0])); return (Math.hypot(...a) + Math.hypot(...b)) / 2; };
  // a random room plan: a staircase of steps (square corners), sometimes with one corner cut at an angle
  const randomPlan = () => {
    const W = 2000 + 100 * Math.floor(rnd() * 30), Dd = 2000 + 100 * Math.floor(rnd() * 30), k = 1 + Math.floor(rnd() * 3), P = [[0, 0], [W, 0]];
    let x = W, z = 0;
    for (let i = 0; i < k; i++) {                     // steps down the right-hand side, each further in and further out
      z += 100 * Math.ceil(rnd() * (Dd - z) / 100 / (k - i)); x -= 100 * Math.ceil(rnd() * (x - 600) / 100 / (k - i + 1));
      if (z >= Dd || x <= 300) break;
      P.push([P[P.length - 1][0], z], [x, z]);
    }
    P.push([P[P.length - 1][0], Dd], [0, Dd]);
    const c = 100 * (1 + Math.floor(rnd() * 5));
    if (rnd() < 0.3 && P[2][1] > c && P[2][0] - c > 0) { P.splice(1, 1, [W - c, 0], [W, c]); }   // cut the back-right corner
    return P.filter((p, i) => i === 0 || p[0] !== P[i - 1][0] || p[1] !== P[i - 1][1]).map(([x, z]) => ({ x, z }));
  };
  // random rooms: each wall's face is exactly that wall minus its holes, and there's one space per hole
  for (let n = 0; n < 300; n++) {
    const h = 2200 + Math.round(rnd() * 600), slope = ["none", "x", "z"][n % 3], h1 = slope === "none" ? h : h + Math.round(rnd() * 400 - 200);
    const R = normalizeRoom({ h, slope, h1, plan: randomPlan(), features: [] }), Ws = wallsOf(R);
    for (let k = 0; k < 5; k++) {
      const wall = Math.floor(rnd() * Ws.length), L = Ws[wall].len;
      if (L < 500) continue;
      // holes on one wall don't overlap each other (as on a real wall)
      const a0 = Math.round(rnd() * (L - 400)), a1 = a0 + 100 + Math.round(rnd() * (L - a0 - 100)), y0 = rnd() < 0.4 ? 0 : Math.round(rnd() * 1000), y1 = y0 + 100 + Math.round(rnd() * (Math.min(h, h1) - y0 - 150));
      if (R.features.some(f => f.wall === wall && f.kind !== "buildout" && a0 < f.a[1] && f.a[0] < a1 && y0 < f.y[1] && f.y[0] < y1)) continue;
      R.features.push({ id: "f" + k, wall, kind: ["window", "door", "recess", "buildout"][Math.floor(rnd() * 4)], a: [a0, a1], y: [y0, y1], depth: 20 + Math.round(rnd() * 300), sill: { out: 30, t: 20 } });
    }
    const S = roomShell(R);
    Ws.forEach(Wl => {
      const top = p => ceilingAt(R, p[0], p[1]);
      const holes = R.features.filter(f => f.wall === Wl.i && f.kind !== "buildout").reduce((t, f) => t + (f.a[1] - f.a[0]) * (f.y[1] - f.y[0]), 0);
      const got = S.faces.filter(f => f.main && f.wall === Wl.i).reduce((t, f) => t + area(f.quad), 0);
      check(Math.abs(got - (Wl.len * (top(Wl.p0) + top(Wl.p1)) / 2 - holes)) < 1, `room ${n}: wall ${Wl.i}'s face is the wall minus its holes`);
      check(S.faces.filter(f => f.main && f.wall === Wl.i).every(f => { const c = f.quad.reduce((a, q) => [a[0] + q[0] / 4, a[1] + q[2] / 4], [0, 0]); return Math.abs((c[0] - Wl.p0[0]) * Wl.n[0] + (c[1] - Wl.p0[1]) * Wl.n[1]) < 1e-6; }), `room ${n}: wall ${Wl.i}'s face lies on the wall`);
    });
    check(S.spaces.filter(b => !b.solid).length === R.features.filter(f => f.kind !== "buildout").length, `room ${n}: one space per hole`);
    // the inward normals point into the room: a step in from the middle of each wall is on the floor
    check(Ws.every(Wl => { const m = [(Wl.p0[0] + Wl.p1[0]) / 2 + Wl.n[0] * 5, (Wl.p0[1] + Wl.p1[1]) / 2 + Wl.n[1] * 5]; return covers([R.plan.map(p => [p.x, p.z])], [m[0] - 1, m[0] + 1, m[1] - 1, m[1] + 1]); }), `room ${n}: every wall faces into the room`);
    // "is this box inside the room?" matches a fine check of the floor, for random boxes on a 50 mm grid
    for (let t = 0; t < 20; t++) {
      const x0 = 50 * Math.floor(rnd() * R.w / 50), z0 = 50 * Math.floor(rnd() * R.d / 50), x1 = x0 + 50 * (1 + Math.floor(rnd() * 30)), z1 = z0 + 50 * (1 + Math.floor(rnd() * 30));
      const poly = R.plan.map(p => [p.x, p.z]), fine = [];
      for (let x = x0 + 12.5; x < x1; x += 25) for (let z = z0 + 12.5; z < z1; z += 25) fine.push(covers([poly], [x - 0.1, x + 0.1, z - 0.1, z + 0.1]));
      check(covers([poly], [x0 + 0.5, x1 - 0.5, z0 + 0.5, z1 - 0.5]) === fine.every(Boolean), `room ${n}: box ${x0}–${x1} × ${z0}–${z1} inside the floor plan or not`);
    }
  }
  // editing the plan: lengths, directions, splitting a wall and taking a corner out keep features where they are
  {
    const R = normalizeRoom({ w: 3000, d: 2500, h: 2500, slope: "none", h1: 2500, walls: { back: true, left: true, right: true, front: false },
      features: [{ id: "a", wall: "front", kind: "door", a: [200, 1130], y: [0, 2115], depth: 150 }, { id: "b", wall: "left", kind: "window", a: [500, 1500], y: [900, 2000], depth: 200 }] });
    check(R.plan.length === 4 && R.plan[2].hide && !R.walls, "an old rectangle room becomes a plan with the front wall hidden");
    check(JSON.stringify(R.features.map(f => [f.wall, f.a])) === JSON.stringify([[2, [1870, 2800]], [3, [1000, 2000]]]), "front and left features are measured from the wall's first corner now");
    const before = roomShell(R).spaces.map(s => s.foot.map(p => p.map(v => Math.round(v))));
    splitWall(R, 2);
    check(R.plan.length === 5 && JSON.stringify(roomShell(R).spaces.map(s => s.foot.map(p => p.map(v => Math.round(v))))) === JSON.stringify(before), "splitting a wall leaves the door and window where they were");
    removeCorner(R, 3);
    check(R.plan.length === 4 && JSON.stringify(roomShell(R).spaces.map(s => s.foot.map(p => p.map(v => Math.round(v))))) === JSON.stringify(before), "taking the corner out again leaves them where they were");
    setWall(R, 0, { len: 3500 });
    check(R.plan[1].x === 3500 && R.plan[2].x === 3500 && R.plan[3].x === 0 && R.plan[2].z === 2500, "a longer back wall stretches the room: the right wall moves out, the left stays");
    setWall(R, 1, { len: 2000 });
    check(R.plan[2].z === 2000 && R.plan[3].z === 2000 && R.plan[0].z === 0, "a shorter right wall brings the front wall in");
    R.plan[0].x = -200; const sh = settlePlan(R);
    check(sh[0] === 200 && Math.min(...R.plan.map(p => p.x)) === 0 && R.w === 3700, "a corner past x = 0 shifts the plan back to 0 (and says by how much)");
    Object.entries(PRESETS).forEach(([k, p]) => { const Q = normalizeRoom({ h: 2500, slope: "none", plan: p.plan(3000, 2500) }); check(Q.w === 3000 && Q.d === 2500 && wallsOf(Q).every(w => w.len > 0), `preset ${k} fits the room`); });
    // an L-shaped room: the inner corner's floor is not part of the room
    const L = normalizeRoom({ h: 2500, slope: "none", plan: PRESETS.L.plan(3000, 2500) });
    check(placeProblem(L, [[2000, 2600], [0, 800], [1500, 2100]]) !== "" && placeProblem(L, [[200, 800], [0, 800], [1500, 2100]]) === "", "in an L-shaped room the missing corner is outside, the rest inside");
    // a 45° corner: a box tucked into the corner is flagged, one clear of it isn't
    const C = normalizeRoom({ h: 2500, slope: "none", plan: PRESETS.corner.plan(3000, 2500) });
    check(placeProblem(C, [[2600, 3000], [0, 800], [0, 400]]) !== "" && placeProblem(C, [[2000, 2400], [0, 800], [0, 400]]) === "", "the cut corner is a wall, things can't stand in it");
  }
  // the bijkeuken: the open bay is 700 × 1180 and 147 deep, the hatch sits in it, the worktop clears the sill
  const W = JSON.parse(fs.readFileSync(new URL("designs/laundry-worktop.workshop.json", root)));
  const Rb = normalizeRoom(D.room), bay = Rb.features.find(f => f.id === "f-bay");
  normalizeRoom(W.room);
  check(bay.a[1] - bay.a[0] === 700 && bay.y[1] === 1180 && bay.depth === 147 && bay.a[1] === Rb.w, "open bay 700 × 1180 by the kitchen wall, 147 back to the old wall (wall.html)");
  check(JSON.stringify(W.room) === JSON.stringify(D.room), "the worktop design has the same room as the cupboard");
  const bnd = boundsOf;
  const Sb = roomShell(W.room);
  W.items.concat(D.items).forEach(it => check(placeProblem(W.room, bnd(it), Sb) === "", `${it.name} stands inside the room (or in the bay)`));
  check(placeProblem(W.room, [[1000, 1100], [0, 100], [-20, 0]], Sb) !== "", "something behind the OSB outside the bay is flagged");
  W.items.concat(D.items).forEach(it => check(!solidsHit(Sb, bnd(it)).length, `${it.name} clear of the window sill`));
  const wt = W.items.find(i => i.name === "WT"), wb = bnd(wt);
  check(wb[0][0] === 1290 && wb[0][1] === Rb.w && wb[1][1] === 918 && wb[2][1] === 650, "worktop 1290 → kitchen wall, top 918, 650 deep (cupboard.html)");
  const hb = bnd(W.items.find(i => i.name === "H"));
  check(hb[0][0] >= bay.a[0] && hb[0][1] <= bay.a[1] && hb[1][0] >= wb[1][1] && hb[1][1] <= bay.y[1] && hb[2][1] === 0, "hatch H inside the bay, over the worktop, flush with the OSB");
  const pw = toProject(W);
  check(pw.room.walls.some(x => x.glass) && pw.room.walls.some(x => x.name === "Open bay (back)"), "the 3D page gets the window glass and the back of the bay");
}

// ---------------- 8. a house: levels, rooms side by side, a pitched roof, furniture ----------------
{
  const H = Object.assign({ format: "workshop/1", id: "h", name: "House", items: [], stock: [], steps: [] }, houseTemplate());
  check(levelsOf(H).length === 3 && roomsOf(H).length === 8 && roomsOn(H, "l1").length === 4, "the house template has 3 levels and 8 rooms");
  check(levelAt(H, 0).id === "g" && levelAt(H, 2899).id === "g" && levelAt(H, 2900).id === "l1" && levelAt(H, 9000).id === "l2", "things belong to the level whose floor they stand on");
  let S = houseShells(H);
  check(S.every(e => e.shell.faces.every(f => f.quad.every(q => q[1] >= e.base - 1e-6))), "every room's walls start at its level's floor");
  check(placeInHouse(H, [[500, 1500], [0, 800], [500, 1500]], S) === "", "a box in the living room is fine");
  check(placeInHouse(H, [[500, 1500], [0, 800], [4800, 5600]], S) !== "", "a box through the wall between living room and kitchen is flagged");
  check(placeInHouse(H, [[500, 1500], [2900, 3700], [500, 1500]], S) === "", "the same box upstairs is in bedroom 1");
  check(placeInHouse(H, [[2950, 3050], [2900, 3700], [5000, 5200]], S) !== "", "upstairs, a box in the gap between the bedrooms is flagged");
  // a doorway from the kitchen into the living room: the gap between them (100) becomes floor you can stand in
  const K = roomsOf(H).find(r => r.name === "Kitchen");
  K.features.push({ id: "kd", wall: 0, kind: "door", a: [1000, 1900], y: [0, 2115], depth: 100, open: true });
  S = houseShells(H);
  check(placeInHouse(H, [[1100, 1800], [0, 2000], [5000, 5600]], S) === "", "through an open doorway between two rooms is fine");
  check(placeInHouse(H, [[1100, 1800], [0, 2200], [5000, 5600]], S) !== "", "taller than the doorway is flagged");
  // the attic: a pitched roof, 2700 under the ridge (z 4500) and 700 at the back and front
  const A = roomsOf(H).find(r => r.name === "Attic"), base = 5700;
  check(Math.abs(ceilingOver(H, 1000, 4500, base, S) - (base + 2700)) < 1e-6 && Math.abs(ceilingOver(H, 1000, 1, base, S) - (base + 700)) < 1 && Math.abs(ceilingOver(H, 1000, 8999, base, S) - (base + 700)) < 1, "the attic is high under the ridge and low at the eaves");
  const cp = ceilingPolys(A), pa = P => Math.abs(P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + p[0] * q[2] - q[0] * p[2]; }, 0)) / 2e6;
  check(cp.length === 2 && Math.abs(cp.reduce((t, P) => t + pa(P), 0) - areaOf(A)) < 1e-6, "the attic ceiling is two pieces folded along the ridge, as big as the floor");
  const area = q => { const c = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], sb = (u, v) => u.map((x, i) => x - v[i]);
    const a = c(sb(q[1], q[0]), sb(q[2], q[0])), b = c(sb(q[2], q[0]), sb(q[3], q[0])); return (Math.hypot(...a) + Math.hypot(...b)) / 2; };
  const side = roomShell(A).faces.filter(f => f.main && f.wall === 1).reduce((t, f) => t + area(f.quad), 0);
  check(Math.abs(side - 9000 * (2700 + 700) / 2) < 1, "the attic's side wall comes to a point under the ridge (a gable)");
  // a single sloped room still works as before (the bijkeuken)
  const Rb = normalizeRoom(JSON.parse(JSON.stringify(D.room)));
  check(ceilingAt(Rb, 0, 0) === Rb.h && ceilingAt(Rb, Rb.w, 0) === Rb.h1, "the bijkeuken's ceiling still runs from 2450 to 2473");
  // moving the plan past 0 moves every room together
  roomsOf(H).forEach(r => r.plan.forEach(p => { p.x -= 250; }));
  check(settleHouse(H)[0] === 250 && Math.min(...roomsOf(H).flatMap(planPoints).map(p => p[0])) === 0, "the house is shifted back to 0 as a whole");
  const lv = addLevel(H);
  check(levelsOf(H).length === 4 && lv.y === 5700 + 2700 + 300 && roomsOn(H, lv.id).length === 1, "a new level goes on top, on the highest ceiling plus the floor, with the rooms below");
  const nr = addRoom(H, { level: "g", name: "Shed" });
  check(roomsOn(H, "g").length === 4 && Math.min(...nr.plan.map(p => p.x)) >= Math.max(...roomsOn(H, "g").filter(r => r !== nr).flatMap(r => r.plan.map(p => p.x))) + 100, "a new room goes next to the others, a wall away");
  const first = H.room; check(removeRoom(H, first) && H.room !== first && roomsOf(H).length === 9, "the first room can be taken out: the next one takes its place");
  // furniture: every part inside its footprint (handles may stick out a little), whichever way it faces
  CATALOGUE.forEach((c, k) => {
    const it = newFurniture(k); it.pos = [1000, it.pos[1], 2000];
    for (let f = 0; f < 4; f++) {
      const P = furnitureParts(it), [x0, y0, z0] = it.pos, [sx, sy, sz] = it.size;
      check(P.length > 0 && P.every(p => p.box[0] >= x0 - 30 && p.box[1] <= x0 + sx + 30 && p.box[4] >= z0 - 30 && p.box[5] <= z0 + sz + 30 && p.box[2] >= y0 - 1e-6 && p.box[3] <= y0 + sy + (c.type.startsWith("stairs") ? 1100 : 200) && p.box[1] > p.box[0] && p.box[5] > p.box[4]), `${c.name} facing ${f}: its parts fit its footprint`);
      const before = JSON.stringify([it.size, it.pos]); turnFurniture(it); turnFurniture(it); turnFurniture(it); turnFurniture(it);
      check(JSON.stringify([it.size, it.pos]) === before, `${c.name}: four quarter turns bring it back`);
      turnFurniture(it);
    }
  });
  // the 3D page gets every room's floor and the furniture in colour
  H.items.push(Object.assign(newFurniture("sofa"), { id: "s1", pos: [500, 0, 500] }));
  const ph = toProject(H);
  check(ph.room.floors.length === roomsOf(H).length && ph.room.context.some(c => c.color != null) && ph.room.context.filter(c => !c.part).length === 1, "the 3D page gets the house's floors and the sofa, named once");
}

// ---------------- 9. thick walls, dormers, door swings, slabs, roofs ----------------
{
  const qa = q => { const c = (u, v) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], sb = (u, v) => u.map((x, i) => x - v[i]);
    const a = c(sb(q[1], q[0]), sb(q[2], q[0])), b = c(sb(q[2], q[0]), sb(q[3], q[0])); return (Math.hypot(...a) + Math.hypot(...b)) / 2; };
  // a plain 3000 × 2000 room, walls 100 thick all round: outside faces are the outside perimeter × height, the caps
  // fill the ring between the inside and the outside, and corners meet (mitred)
  const R = normalizeRoom({ h: 2500, slope: "none", plan: rectPlan(3000, 2000).map(c => ({ x: c.x, z: c.z, name: c.name })), features: [] });
  let S = wallSolids(R, [100, 100, 100, 100]);
  const outA = S.filter(f => f.c === "outside").reduce((t, f) => t + qa(f.quad), 0), capA = S.filter(f => f.c === "cut").reduce((t, f) => t + qa(f.quad), 0);
  check(Math.abs(outA - 2 * (3200 + 2200) * 2500) < 1, "thick walls: the outside faces are the outside perimeter times the height");
  check(Math.abs(capA - (3200 * 2200 - 3000 * 2000)) < 1, "thick walls: the caps on top fill the ring between inside and outside");
  // a window right through: the outside face loses the window, and four reveals line the hole beyond the room's own depth
  R.features = [{ id: "w", kind: "window", wall: 0, a: [500, 1500], y: [900, 2100], depth: 40 }];
  S = wallSolids(R, [100, 100, 100, 100]);
  const outB = S.filter(f => f.c === "outside").reduce((t, f) => t + qa(f.quad), 0), rev = S.filter(f => f.name === "reveal" || f.name === "sill").reduce((t, f) => t + qa(f.quad), 0);
  check(Math.abs(outA - outB - 1000 * 1200) < 1 && Math.abs(rev - 60 * 2 * (1000 + 1200)) < 1, "thick walls: a window goes right through, with reveals the rest of the way");
  // a dormer: on its side of the ridge the ceiling is never lower than the dormer's, and the ceiling folds where they meet
  const A = normalizeRoom({ h: 3000, h1: 1000, slope: "roof-z", ridge: 3000, dormer: { h: 2400, side: "lo" }, plan: rectPlan(4000, 5000).map(c => ({ x: c.x, z: c.z })), features: [] });
  check(ceilingAt(A, 100, 3000) === 3000 && ceilingAt(A, 100, 0) === 2400 && ceilingAt(A, 100, 5000) === 3000 - 2000 * 2000 / 3000, "a dormer lifts the ceiling on its side; the ridge can sit off-centre");
  const fo = foldsOf(A), cp = ceilingPolys(A), pa = P => Math.abs(P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + p[0] * q[2] - q[0] * p[2]; }, 0)) / 2e6;
  check(fo.at.length === 2 && Math.abs(fo.at[0] - 2100) < 1e-6 && cp.length === 3 && Math.abs(cp.reduce((t, P) => t + pa(P), 0) - areaOf(A)) < 1e-9, "a dormer ceiling comes in three flat pieces that add up to the floor");
  check(cp.every(P => P.every(p => Math.abs(p[1] - ceilingAt(A, p[0], p[2])) < 1e-6)), "every corner of every ceiling piece is at the ceiling height");
  // door swings: the leaf is as long as the opening, square to the wall, hinged on it
  const Dr = normalizeRoom({ h: 2500, plan: rectPlan(3000, 3000), features: [{ id: "d", kind: "door", wall: 0, a: [500, 1300], y: [0, 2100], depth: 100 }, { id: "e", kind: "door", wall: 2, a: [400, 2000], y: [0, 2100], depth: 100, swing: "out-both" }] });
  const sw = doorSwings(Dr);
  check(sw.length === 3 && sw[0].r === 800 && sw[0].hinge[0] === 500 && sw[0].hinge[1] === 0 && sw[0].leaf[1] === 800 && sw[0].shut[0] === 1300, "a door swings in from its hinge, its leaf as long as the opening");
  check(sw[1].r === 800 && sw[1].leaf[1] === 3000 + 100 + 800, "French doors: two leaves, swinging out past the wall's depth");
  // the house template: walls between rooms split the gap, outside walls take the level's thickness
  const H = Object.assign({ format: "workshop/1", id: "h", name: "House", items: [], stock: [], steps: [] }, houseTemplate());
  const t0 = wallThickness(H, H.room);
  check(t0[0] === 300 && t0[2] === 50 && t0.outside[0] && !t0.outside[2], "the living room: 300 outside walls, 50 each side of the 100 gap to the kitchen");
  const ol = outlineOf(H, H.room);
  check(JSON.stringify(ol) === JSON.stringify([[-300, -300], [5700, -300], [5700, 5250], [-300, 5250]]), "a room's outline runs round the outside of its walls");
  // a stairwell (void room) upstairs: no floor slab there
  const lv1 = levelsOf(H)[1];
  H.rooms.push(normalizeRoom({ id: "sw", name: "Stairwell", level: lv1.id, h: 2500, void: true, plan: rectPlan(800, 2000).map(c => ({ x: c.x + 100, z: c.z + 6000 })), features: [] }));
  const sl = slabsOf(H);
  check(!sl.some(b => b.name === "floor of Stairwell") && sl.filter(b => b.y1 === 2900).length === 4 && sl.find(b => b.name === "floor of Second floor (attic)").poly.length === 4, "floors between levels: one under each room, none under the stairwell, one under the whole attic");
  const rf = roofFaces(H, levelsOf(H)[2]);
  check(rf.filter(f => f.name === "roof").length === 2 && rf.filter(f => f.name === "gable").length === 4 && rf.every(f => f.quad.every(q => q.every(Number.isFinite))), "the attic's roof: two slopes and the gable ends");
  // a roof with a dormer: its front wall, two sides and flat top, and the roof cut round it
  levelsOf(H)[2].roof.dormers = [{ side: "lo", a: [1000, 4000], front: 1500, h: 2200 }];
  const rd = roofFaces(H, levelsOf(H)[2]);
  check(rd.filter(f => f.name.startsWith("dormer")).length === 4 && rd.filter(f => f.name === "roof").length === 5, "a dormer: front, sides and top, with the roof round it in pieces");
}

// ---------------- 10. stairs, gardens, walking ----------------
{
  const area = P => Math.abs(P.reduce((t, p, i) => { const q = P[(i + 1) % P.length]; return t + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
  // every kind of stair: one tread per riser, evenly up, and together they cover the whole stair exactly
  ["none", "top", "bottom", "both"].forEach(wind => [[830, 2850, 2010], [800, 2600, 3400], [900, 2750, 2100]].forEach(([W, H, Dp]) => {
    const S = stairPlan(W, H, Dp, { wind });
    check(S.treads.length === S.n && S.n === Math.round(H / 190), `stairs ${wind} ${W}×${Dp}: one tread per riser`);
    check(S.treads.every((t, k) => near(t.y, (k + 1) * H / S.n, 1e-6)), `stairs ${wind}: each tread one rise above the last, the top one at the floor above`);
    check(near(S.treads.reduce((t, x) => t + area(x.poly), 0), W * Dp, 1), `stairs ${wind} ${W}×${Dp}: the treads cover the stair, no gaps, no overlaps`);
    check(S.treads.every(t => t.poly.every(p => p[0] > -1e-6 && p[0] < W + 1e-6 && p[1] > -1e-6 && p[1] < Dp + 1e-6)), `stairs ${wind}: every tread inside the stair's footprint`);
  }));
  // winders at the bottom: you step on from the side, so the first tread touches u = 0 in the bottom square
  const Sb = stairPlan(830, 2750, 2030, { wind: "both" });
  check(Sb.treads[0].poly.some(p => near(p[0], 0, 1e-6) && p[1] > 2030 - 830 - 1e-6) && Sb.treads[Sb.n - 1].poly.some(p => near(p[0], 0, 1e-6) && p[1] < 830 + 1e-6), "turns at both ends: on from the side at the bottom, off to the same side at the top");
  const st = Object.assign(newFurniture("Stairs (turns at the bottom and the top)"), { pos: [0, 0, 0] });
  check(st.wind === "both" && furnitureParts(st)[0].role === "tread" && furnitureParts(st).every(p => p.box.every(Number.isFinite)), "the catalogue's stairs come with their turns, bottom tread first");
  // a small house: a hall with stairs up to a landing, and a garden behind it
  const Hs = { format: "workshop/1", id: "w", name: "Walk", stock: [], steps: [],
    levels: [{ id: "g", name: "Ground floor", y: 0, h: 2600, outer: 300 }, { id: "f", name: "First floor", y: 2850, h: 2450, outer: 300 }],
    room: normalizeRoom({ id: "a", name: "Hall", level: "g", h: 2600, plan: rectPlan(2000, 4000), features: [{ id: "bd", kind: "door", wall: 2, a: [600, 1400], y: [0, 2100], depth: 300 }] }),
    rooms: [normalizeRoom({ id: "l", name: "Landing", level: "f", h: 2450, plan: [{ x: 830, z: 0 }, { x: 2000, z: 0 }, { x: 2000, z: 4000 }, { x: 830, z: 4000, hide: true }], features: [] }),
      normalizeRoom({ id: "v", name: "Well", level: "f", h: 2450, void: true, plan: rectPlan(830, 4000).map((c, i) => Object.assign(c, { hide: i === 1 })), features: [] }),
      normalizeRoom({ id: "gd", name: "Garden", level: "g", h: 1800, outdoor: true, plan: [{ x: -150, z: 4300, hide: true }, { x: 2150, z: 4300 }, { x: 2150, z: 12000 }, { x: -150, z: 12000 }], features: [] })],
    items: [Object.assign(newFurniture("Stairs (quarter turn at the top)"), { id: "s", pos: [0, 0, 400], size: [830, 2850, 3500], face: 2, turn: "left" })] };
  const tH = wallThickness(Hs, Hs.room);
  check(tH[2] === 300 && tH.outside[2], "a garden behind the house doesn't make the back wall thinner: it's still an outside wall");
  check(!slabsOf(Hs).some(b => b.name.includes("Garden")) && ceilingOver(Hs, 1000, 8000, 0) === Infinity, "a garden gets no floor slab, no roof, and no ceiling over it");
  check(wallThickness(Hs, roomsOf(Hs)[3]).every(t => t === 40), "a garden's walls are 40 mm fences");
  const W = walkWorld(Hs);
  // walk down the hall: the end wall stops you a body's width short of it
  let s = { x: 1500, z: 500, feet: 0 };
  for (let i = 0; i < 200; i++) s = walkStep(W, s, 0, 30, 0.02);
  check(s.feet === 0 && s.z < 4000 - 150 && s.z > 4000 - 260, "walking into a wall stops you at it");
  // out through the back door into the garden
  s = { x: 1000, z: 3500, feet: 0 };
  for (let i = 0; i < 100; i++) s = walkStep(W, s, 0, 30, 0.02);
  check(s.z > 5000 && s.feet === 0, "through the open back door and out into the garden");
  // up the stairs: along the walking line, then out to the landing at the top
  s = { x: 415, z: 300, feet: 0 };
  for (let i = 0; i < 200; i++) s = walkStep(W, s, 0, 20, 0.02);
  for (let i = 0; i < 100; i++) s = walkStep(W, s, 20, 0, 0.02);
  check(near(s.feet, 2850, 1e-6) && s.x > 900, "up the stairs, round the turn at the top and onto the landing");
  // and over the edge of the stairwell: you fall back down to the stairs
  s = { x: 1200, z: 1500, feet: 2850 };
  for (let i = 0; i < 120; i++) s = walkStep(W, s, -20, 0, 0.02);
  check(s.feet < 2850 - 300, "walk off the landing into the stairwell and you drop onto the stairs below");
}

// ---------------- report ----------------
console.log(`${pass} checks passed, ${fail} failed (${RUNS} random sheet layouts and ${RUNS} random planks included).`);
if (fail) { console.log(failures.join("\n")); process.exit(1); }
