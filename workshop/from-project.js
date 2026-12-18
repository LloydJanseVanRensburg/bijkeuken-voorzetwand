// Turns a 3D build project (projects/<id>.js) into a Workshop design (workshop/1): the boards as pieces,
// the room, the things in it, and the steps with their words. Fittings (screws, hinges, legs) and the
// step player's poses aren't part of a Workshop design, so they're left out.
//
// Used once per project to write designs/<id>.workshop.json:
//   node workshop/from-project.js fridge-cupboard
// A part may say which wood it's cut from with `stock: "<stock id>"`; otherwise it's opts.defaultStock.
// The settings per project are in CONFIG at the bottom.

const strip = s => String(s).replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();

export function fromProject(P, { stock, defaultStock, room, hardware = [], updated = Date.now() }) {
  const stockById = id => stock.find(s => s.id === id);
  const items = P.parts.map(p => {
    const s = stockById(p.stock || defaultStock);
    const b = p.box, size = [b[1] - b[0], b[3] - b[2], b[5] - b[4]];
    // the thickness is the side that matches the stock; length and width are the other two, longest first
    const tAx = [0, 1, 2].filter(a => Math.abs(size[a] - s.t) < 0.5).sort((a, c) => size[a] - size[c])[0] ?? [0, 1, 2].sort((a, c) => size[a] - size[c])[0];
    const [lAx, wAx] = [0, 1, 2].filter(a => a !== tAx).sort((a, c) => size[c] - size[a]);
    // edge tape: the project names faces ("z+"); the design names the board's own edges ("W+")
    const tape = (p.tape || []).map(f => { const a = "xyz".indexOf(f[0]); return (a === lAx ? "L" : a === wAx ? "W" : null) + (f[1] === "+" ? "+" : "-"); }).filter(e => e[0] !== "n");
    return Object.assign({ id: "p-" + p.id, kind: "piece", name: p.id, note: p.name, stock: s.id, dims: [size[lAx], size[wAx], size[tAx]], axes: [lAx, wAx, tAx], pos: [b[0], b[2], b[4]] }, tape.length ? { tape } : {});
  });
  const things = (P.room?.context || []).map((c, i) => {
    const b = c.box;
    return { id: "c-" + i, kind: "box", name: c.name, size: [b[1] - b[0], b[3] - b[2], b[5] - b[4]], pos: [b[0], b[2], b[4]] };
  });
  const steps = P.steps.map((s, i) => ({
    id: "s-" + (i + 1),
    title: strip(s.title),
    text: [...(s.do || []).map(strip), ...(s.check ? ["Check: " + strip(s.check)] : [])].join("\n"),
    pieces: (s.build || []).map(id => "p-" + id)
  }));
  // hardware rules name pieces by their code; in the design they point at the piece ids
  const ref = code => "p-" + code;
  const hw = hardware.map((h, i) => {
    const r = { id: "h-" + (i + 1), ...h };
    ["a", "b", "door", "side", "piece"].forEach(k => { if (r[k] && !/^(wall:|floor)/.test(r[k])) r[k] = ref(r[k]); });
    if (r.pieces) r.pieces = r.pieces.map(ref);
    return r;
  });
  return { format: "workshop/1", id: P.id, name: P.title, updated, room, stock, items: [...items, ...things], steps, hardware: hw, cut: { kerf: 4, trim: 0, rotate: false } };
}

// ---------------- run from the command line ----------------
// Per project: the wood it's cut from, the room as a Workshop room, and parts cut from other wood.
const CONFIG = {
  "fridge-cupboard": {
    stock: [
      { id: "spaan-wit-18", name: "Spaanplaat wit 18", kind: "sheet", t: 18, w: 1250, l: 2500, color: "#f2f1ec", note: "as bought: 4 sheets" },
      { id: "meubelpaneel-wit-18", name: "Meubelpaneel wit 18", kind: "sheet", t: 18, w: 300, l: 2500, color: "#f6f5f1", note: "as bought: 1 board, for P and V" },
      { id: "vuren-44x94", name: "Vuren 44 × 94", kind: "timber", t: 44, w: 94, l: 3000, color: "#e9d2a0", note: "as bought for the stud wall" },
      { id: "lat-22x44", name: "Vuren lat 22 × 44", kind: "timber", t: 22, w: 44, l: 2400, color: "#eed9ad", note: "typical size: check on the shelf" }
    ],
    defaultStock: "spaan-wit-18",
    partStock: { P: "meubelpaneel-wit-18", V: "meubelpaneel-wit-18" },
    // x along the OSB wall from the exterior wall, z out into the room; the kitchen side and the room side are open
    room: { w: 2605, d: 3400, h: 2450, slope: "none", h1: 2450, walls: { back: true, left: true, right: false, front: false } },
    // the same holes as the plan (cupboard-build.html steps 3–6); brackets, legs and the plinth aren't rules yet
    hardware: [
      ...[["S2", "BR"], ["S2", "TR"], ["S3", "BR"], ["S3", "TR"], ["S2", "FL"], ["S1", "BL"], ["S1", "FL"], ["S1", "TL"]].map(([a, b]) => ({ type: "joint", a, b })),
      ...[["S2", "AC"], ["S3", "AC"]].map(([a, b]) => ({ type: "joint", a, b, ends: 100, count: 3 })),
      { type: "pins", piece: "S1", face: "+", from: 1728, rows: [100, 530] }, { type: "pins", piece: "S2", face: "-", from: 1728, rows: [100, 530] },
      { type: "pins", piece: "S2", face: "+", from: 1744, rows: [100, 470] }, { type: "pins", piece: "S3", face: "-", from: 1744, rows: [100, 470] },
      { type: "hinge", door: "D1", side: "S1" }, { type: "hinge", door: "D2", side: "S3" }, { type: "hinge", door: "D3", side: "S1" }, { type: "hinge", door: "D4", side: "S3" },
      { type: "handle", door: "D1", edge: "right", from: 997, c2c: 320 }, { type: "handle", door: "D2", edge: "left", from: 997, c2c: 320 },
      { type: "handle", door: "D3", edge: "right", from: 39, c2c: 160 }, { type: "handle", door: "D4", edge: "left", from: 39, c2c: 160 },
      // brackets: BL and TL at the middle side, the filler, the wall, under FR (step = the build step they go on in)
      { type: "bracket", a: "S2", faceA: "-x", b: "BL", faceB: "+y", at: [100, 500], step: "s-9" }, { type: "bracket", a: "S2", faceA: "-x", b: "TL", faceB: "-y", at: [100, 500], step: "s-9" },
      { type: "bracket", a: "S1", faceA: "-x", b: "F", faceB: "-z", at: [300, 1900], step: "s-14" },
      { type: "bracket", a: "S1", faceA: "+x", b: "wall:back", at: [1090, 1720], step: "s-15" }, { type: "bracket", a: "S2", faceA: "-x", b: "wall:back", at: [1090, 1720], step: "s-15" },
      { type: "bracket", a: "S3", faceA: "-x", b: "wall:back", at: [200, 1090], step: "s-15" },
      { type: "bracket", a: "S2", faceA: "+x", b: "FR", faceB: "-y", at: [60, 500], step: "s-16" }, { type: "bracket", a: "S3", faceA: "-x", b: "FR", faceB: "-y", at: [60, 500], step: "s-16" },
      // legs: plates in step 11, the legs themselves in step 13; clips on the plinth in step 18
      { type: "legs", pieces: ["S1", "S2", "S3", "BL", "BR"], x: [30, 603, 1210], z: [80, 530], step: "s-11", stepLegs: "s-13" },
      { type: "clips", piece: "P", step: "s-18" }
    ]
  }
};
if (typeof process !== "undefined" && process.argv?.[1]?.endsWith("from-project.js")) {
  const fs = await import("node:fs");
  const id = process.argv[2], cfg = CONFIG[id];
  if (!cfg) throw new Error(`no CONFIG for "${id}" in workshop/from-project.js`);
  const P = (await import(`../projects/${id}.js`)).default;
  P.parts.forEach(p => { if (cfg.partStock[p.id]) p.stock = cfg.partStock[p.id]; });
  const d = fromProject(P, cfg);
  fs.mkdirSync(new URL("../designs/", import.meta.url), { recursive: true });
  fs.writeFileSync(new URL(`../designs/${id}.workshop.json`, import.meta.url), JSON.stringify(d, null, 1) + "\n");
  console.log(`designs/${id}.workshop.json: ${d.items.length} items, ${d.steps.length} steps`);
}
