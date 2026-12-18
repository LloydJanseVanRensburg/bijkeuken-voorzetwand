// Turns a Workshop design (workshop/1) into what the 3D build page plays (builder.html?d=<site design> or
// ?w=<design in this browser>). Optional `play` fields in the design add what only the walkthrough needs:
// camera views, the carcass lying down or tilting up, dimension lines, notes (see workshop/API.md).

import { sizeOf, boxOf, esc, r1 } from "./geom.js";
export { sizeOf };
import { hardwareOf, tapeFace } from "./hardware.js";
import { normalizeRoom, ceilingPolys, planPoints, wallSolids } from "./room.js";
import { houseShells, roomsOf, isHouse, wallThickness, roofFaces, levelsOf } from "./house.js";
import { furnitureParts, COLOURS as FCOL } from "./furniture.js";

const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "design";

export function toProject(D) {
  const R = normalizeRoom(D.room), pieces = D.items.filter(i => i.kind === "piece");
  const stock = id => (D.stock || []).find(s => s.id === id);
  // part ids are the piece names, made unique
  const taken = new Set(), idOf = new Map();
  pieces.forEach(it => {
    const base = (it.name || "Piece").trim();
    let id = base, n = 2;
    while (taken.has(id)) id = `${base} (${n++})`;
    taken.add(id); idOf.set(it.id, id);
  });
  const parts = pieces.map(it => Object.assign({
    id: idOf.get(it.id),
    name: it.note || stock(it.stock)?.name || "board",
    box: boxOf(it)
  }, it.tape?.length ? { tape: it.tape.map(e => { const f = tapeFace(it, e); return f[1] + f[0]; }) } : {}, it.up ? { up: it.up } : {}));

  // steps: the ones made in the Workshop, then anything not in a step yet. A step's text is one line per
  // instruction; **word** is bold; a line starting "Check:" or "Careful:" becomes the check or the warning.
  const chip = it => `<b>${esc(idOf.get(it.id))}</b> ${it.dims.slice(0, stock(it.stock)?.kind === "timber" ? 1 : 2).map(r1).join(" × ")}`;
  const rich = t => esc(t).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>");
  const byId = new Map(pieces.map(p => [p.id, p]));
  const inStep = new Set();
  const steps = (D.steps || []).map((s, i) => {
    const its = (s.pieces || []).map(id => byId.get(id)).filter(Boolean);
    its.forEach(it => inStep.add(it.id));
    const ids = its.map(it => idOf.get(it.id));
    const lines = String(s.text || "").split("\n").map(l => l.trim()).filter(Boolean);
    const said = re => { const l = lines.find(x => re.test(x)); return l ? rich(l.replace(re, "")) : undefined; };
    const st = {
      phase: "A", title: rich(s.title || `Step ${i + 1}`), sub: its.length ? `${its.length} piece${its.length === 1 ? "" : "s"}` : "",
      do: lines.filter(l => !/^(Check|Careful):/.test(l)).map(rich), check: said(/^Check:\s*/), warn: said(/^Careful:\s*/),
      parts: its.map(chip), build: ids, focus: ids.length ? ids : undefined
    };
    const pl = s.play || {};
    if (pl.sub != null) st.sub = rich(pl.sub);
    if (pl.parts) st.parts = pl.parts.map(rich);
    Object.entries(pl).forEach(([k, v]) => { if (!["sub", "parts"].includes(k)) st[k] = v; });
    Object.keys(st).forEach(k => st[k] === undefined && delete st[k]);
    return st;
  });
  const rest = pieces.filter(it => !inStep.has(it.id));
  if (rest.length) steps.push({
    phase: "A", title: steps.length ? "The rest" : "Build it", sub: steps.length ? "pieces not in a step yet" : `${rest.length} pieces`,
    do: steps.length ? ["These pieces aren't in a step yet: give them one on the Workshop's Steps tab."] : [],
    parts: rest.map(chip), build: rest.map(it => idOf.get(it.id))
  });
  // nothing to build (a house with only furniture in it): one step to walk round it
  if (!steps.length) steps.push({ phase: "A", title: "Look around", sub: "nothing to build yet", do: ["Turn the view to walk round. Cut pieces in the Workshop to make this a build."], parts: [], build: [] });

  // the room (or every room of a house): walls with their windows, doors, recesses and build-outs, and a ceiling
  // that may slope. Floors only for a house: a single room stands on the page's own floor.
  const { w, d } = R, shells = houseShells(D);
  const walls = shells.flatMap(e => e.shell.faces).filter(f => f.c !== "floor").map(f => Object.assign({ name: f.name, c: f.c, inward: f.inward, quad: f.quad }, f.glass ? { glass: true } : {}));
  const floors = shells.length > 1 ? shells.filter(e => !e.R.void).map(e => ({ name: e.R.name || "floor", poly: planPoints(e.R).map(([x, z]) => [x, e.base, z]) })) : [];
  // a house: thick walls (outside in brick, caps and reveals in plaster) and the roof
  if (isHouse(D)) {
    const col = { outside: "brick", cut: "plaster" };
    shells.forEach(e => { const t = wallThickness(D, e.R); wallSolids(e.Ro, t, e.base).forEach(f => walls.push({ name: f.name, c: f.c === "outside" ? (t.outside[f.wall] ? "brick" : e.shell.walls[f.wall].c) : col[f.c] || f.c, inward: f.inward, quad: f.quad })); });
    levelsOf(D).forEach(l => roofFaces(D, l).forEach(f => walls.push({ name: f.name, c: f.c === "outside" ? "brick" : f.c, inward: f.inward, quad: f.quad, both: true })));
  }
  // hardware: fittings and holes, on the part they belong to, from the step that part goes in
  const stepOf = new Map();
  steps.forEach((s, i) => (s.build || []).forEach(id => { if (!stepOf.has(id)) stepOf.set(id, i + 1); }));
  // a rule may say which Workshop step it's fitted in (step: "<step id>", stepLegs for the legs themselves)
  const H = hardwareOf(D), hwItems = [], rules = new Map((D.hardware || []).map(r => [r.id, r]));
  const wsStep = new Map((D.steps || []).map((s, i) => [s.id, i + 1]));
  const when = (rid, on, stage) => { const r = rules.get(rid) || {}; return wsStep.get(r.steps?.[stage] || (stage === "legs" && r.stepLegs) || r.step) || stepOf.get(on) || 1; };
  H.fittings.forEach(f => {
    const on = idOf.get(f.on), { rule, stage, ...x } = f, r = rules.get(rule) || {};
    if (f.on && !on) return;
    const o = { ...x, step: when(rule, on, stage) };
    if (on) o.on = on; else delete o.on;
    if (r.until && wsStep.get(r.until)) o.until = wsStep.get(r.until);
    if (x.type === "confirmat" && r.mark && wsStep.get(r.mark)) o.mark = wsStep.get(r.mark);
    hwItems.push(o);
  });
  H.holes.filter(h => !h.what.startsWith("confirmat") && !h.what.startsWith("hinge cup")).forEach(h => {
    const on = idOf.get(h.on); if (on) hwItems.push({ type: "hole", on, step: when(h.rule, on, h.stage), at: h.at, dir: h.dir, d: h.d, depth: h.depth, tip: `${h.what}, Ø${h.d}` });
  });
  const hs = R.slope === "none" ? `${R.h}` : `${R.h} → ${R.h1}`;
  const context = D.items.filter(i => i.kind !== "piece").flatMap(it => {
    const step = it.from && wsStep.get(it.from) ? { step: wsStep.get(it.from) } : {};
    // furniture comes as its parts, in their own colours; the first carries the name
    if (it.kind === "furniture") return furnitureParts(it).map((p, k) => Object.assign({ name: it.name, box: p.box, color: FCOL[p.c] }, k ? { part: true } : {}, p.axis != null ? { pipe: p.axis } : {}, p.mesh ? { mesh: p.mesh } : {}, step));
    return [Object.assign({ name: it.name, box: boxOf(it) }, it.kind === "pipe" ? { pipe: it.axis } : {}, step)];
  });
  const G = D.play || {};

  const P = {
    id: "ws-" + D.id,
    title: D.name,
    place: G.place || "Workshop design",
    storeKey: G.storeKey || `build:ws-${D.id}:done`,
    tapeStep: G.tapeStep || 1,
    layout: G.layout || { origin: [w + 600, 600], width: 3600, gap: 120 },
    person: G.person || [Math.min(350, w / 2), Math.max(d - 350, d / 2)],
    parts, items: hwItems,
    room: { walls: G.walls || walls, ceiling: G.ceiling || { polys: ceilingPolys(R), label: `ceiling ${hs}` }, floors, context },
    poses: G.poses || { pivot: [0, 0, 0], final: { rot: 0, at: [0, 0, 0] } },
    phases: G.phases || { A: "Build" },
    steps: G.phases ? steps : steps.map((s, i) => Object.assign({ view: [0.55, 0.5, 1] }, i === 0 ? { pose: "final" } : {}, s))
  };
  if (G.guide) P.guide = G.guide;
  if (G.plan) P.plan = G.plan;
  return P;
}
