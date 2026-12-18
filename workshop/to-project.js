// Turns a Workshop design (workshop/1) into a project for the 3D build page (see projects/README.md).
// Used by builder.html (?w=<design id>) and by the Workshop's "Export project file" button.

export const sizeOf = it => {
  if (it.kind === "piece") { const s = [0, 0, 0]; it.axes.forEach((a, i) => { s[a] = it.dims[i]; }); return s; }
  if (it.kind === "pipe") { const s = [it.dia, it.dia, it.dia]; s[it.axis] = it.len; return s; }
  return it.size.slice();
};
const boxOf = it => { const s = sizeOf(it); return [it.pos[0], it.pos[0] + s[0], it.pos[1], it.pos[1] + s[1], it.pos[2], it.pos[2] + s[2]]; };
import { hardwareOf, tapeFace } from "./hardware.js";

const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const r1 = v => Math.round(v * 10) / 10;
const slug = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "design";

export function toProject(D) {
  const R = D.room, pieces = D.items.filter(i => i.kind === "piece");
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
  }, it.tape?.length ? { tape: it.tape.map(e => { const f = tapeFace(it, e); return f[1] + f[0]; }) } : {}));

  // steps: the ones made in the Workshop, then anything not in a step yet
  const chip = it => `<b>${esc(idOf.get(it.id))}</b> ${it.dims.slice(0, stock(it.stock)?.kind === "timber" ? 1 : 2).map(r1).join(" × ")}`;
  const byId = new Map(pieces.map(p => [p.id, p]));
  const inStep = new Set();
  const steps = (D.steps || []).map((s, i) => {
    const its = (s.pieces || []).map(id => byId.get(id)).filter(Boolean);
    its.forEach(it => inStep.add(it.id));
    const ids = its.map(it => idOf.get(it.id));
    return {
      phase: "A", title: esc(s.title || `Step ${i + 1}`), sub: its.length ? `${its.length} piece${its.length === 1 ? "" : "s"}` : "",
      do: String(s.text || "").split("\n").map(l => l.trim()).filter(Boolean).map(esc),
      parts: its.map(chip), build: ids, focus: ids.length ? ids : undefined
    };
  });
  const rest = pieces.filter(it => !inStep.has(it.id));
  if (rest.length) steps.push({
    phase: "A", title: steps.length ? "The rest" : "Build it", sub: steps.length ? "pieces not in a step yet" : `${rest.length} pieces`,
    do: steps.length ? ["These pieces aren't in a step yet: give them one on the Workshop's Steps tab."] : [],
    parts: rest.map(chip), build: rest.map(it => idOf.get(it.id))
  });

  // the room: walls and ceiling follow a sloped ceiling
  const h = (x, z) => R.slope === "x" ? R.h + (R.h1 - R.h) * x / R.w : R.slope === "z" ? R.h + (R.h1 - R.h) * z / R.d : R.h;
  const { w, d } = R, walls = [];
  const P3 = (x, y, z) => [x, y, z];
  if (R.walls.back) walls.push({ name: "back wall", c: "osb", inward: [0, 0, 1], quad: [P3(0, 0, 0), P3(w, 0, 0), P3(w, h(w, 0), 0), P3(0, h(0, 0), 0)] });
  if (R.walls.left) walls.push({ name: "left wall", c: "osb", inward: [1, 0, 0], quad: [P3(0, 0, 0), P3(0, 0, d), P3(0, h(0, d), d), P3(0, h(0, 0), 0)] });
  if (R.walls.right) walls.push({ name: "right wall", c: "osb", inward: [-1, 0, 0], quad: [P3(w, 0, 0), P3(w, 0, d), P3(w, h(w, d), d), P3(w, h(w, 0), 0)] });
  if (R.walls.front) walls.push({ name: "front wall", c: "osb", inward: [0, 0, -1], quad: [P3(0, 0, d), P3(w, 0, d), P3(w, h(w, d), d), P3(0, h(0, d), d)] });
  // hardware: fittings and holes, on the part they belong to, from the step that part goes in
  const stepOf = new Map();
  steps.forEach((s, i) => (s.build || []).forEach(id => { if (!stepOf.has(id)) stepOf.set(id, i + 1); }));
  // a rule may say which Workshop step it's fitted in (step: "<step id>", stepLegs for the legs themselves)
  const H = hardwareOf(D), hwItems = [], rules = new Map((D.hardware || []).map(r => [r.id, r]));
  const wsStep = new Map((D.steps || []).map((s, i) => [s.id, i + 1]));
  const when = (rid, on, legs) => { const r = rules.get(rid) || {}; return wsStep.get(legs && r.stepLegs || r.step) || stepOf.get(on) || 1; };
  H.fittings.forEach(f => { const on = idOf.get(f.on); if (on) { const { rule, legs, ...x } = f; hwItems.push({ ...x, on, step: when(rule, on, legs) }); } });
  H.holes.filter(h => !h.what.startsWith("confirmat") && !h.what.startsWith("hinge cup")).forEach(h => {
    const on = idOf.get(h.on); if (on) hwItems.push({ type: "hole", on, step: when(h.rule, on), at: h.at, dir: h.dir, d: h.d, depth: h.depth, tip: `${h.what}, Ø${h.d}` });
  });
  const hs = R.slope === "none" ? `${R.h}` : `${R.h} → ${R.h1}`;
  const context = D.items.filter(i => i.kind !== "piece").map(it => Object.assign({ name: it.name, box: boxOf(it) }, it.kind === "pipe" ? { pipe: it.axis } : {}));

  return {
    id: "ws-" + D.id,
    title: D.name,
    place: "Workshop design",
    storeKey: `build:ws-${D.id}:done`,
    tapeStep: 1,
    layout: { origin: [w + 600, 600], width: 3600, gap: 120 },
    person: [Math.min(350, w / 2), Math.max(d - 350, d / 2)],
    parts, items: hwItems,
    room: { walls, ceiling: { quad: [P3(0, h(0, 0), 0), P3(w, h(w, 0), 0), P3(w, h(w, d), d), P3(0, h(0, d), d)], label: `ceiling ${hs}` }, context },
    poses: { pivot: [0, 0, 0], final: { rot: 0, at: [0, 0, 0] } },
    phases: { A: "Build" },
    steps: steps.map((s, i) => Object.assign(s, i === 0 ? { pose: "final", view: [0.55, 0.5, 1] } : { view: [0.55, 0.5, 1] }))
  };
}

// A projects/<id>.js file: drop it in projects/ and add a line to projects/index.js.
export function toProjectFile(D) {
  const P = toProject(D);
  P.id = slug(D.name);
  P.storeKey = `build:${P.id}:done`;
  return { name: `${P.id}.js`, id: P.id, text: `// ${D.name}: made in the Workshop (workshop.html), ${new Date().toISOString().slice(0, 10)}.\n// Sizes in mm, room coordinates: x along the back wall, y up, z out from it.\nexport default ${JSON.stringify(P, null, 1)};\n` };
}
