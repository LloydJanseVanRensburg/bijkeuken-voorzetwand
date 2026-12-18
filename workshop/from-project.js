// Turns a 3D build project (projects/<id>.js) into a Workshop design (workshop/1): the boards as pieces,
// the room, the things in it, and the steps with their words. Fittings (screws, hinges, legs) and the
// step player's poses aren't part of a Workshop design, so they're left out.
//
// Used once per project to write designs/<id>.workshop.json:
//   node workshop/from-project.js fridge-cupboard
// A part may say which wood it's cut from with `stock: "<stock id>"`; otherwise it's opts.defaultStock.
// The settings per project are in CONFIG at the bottom.

const strip = s => String(s).replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/\s+/g, " ").trim();

export function fromProject(P, { stock, defaultStock, room, updated = Date.now() }) {
  const stockById = id => stock.find(s => s.id === id);
  const items = P.parts.map(p => {
    const s = stockById(p.stock || defaultStock);
    const b = p.box, size = [b[1] - b[0], b[3] - b[2], b[5] - b[4]];
    // the thickness is the side that matches the stock; length and width are the other two, longest first
    const tAx = [0, 1, 2].filter(a => Math.abs(size[a] - s.t) < 0.5).sort((a, c) => size[a] - size[c])[0] ?? [0, 1, 2].sort((a, c) => size[a] - size[c])[0];
    const [lAx, wAx] = [0, 1, 2].filter(a => a !== tAx).sort((a, c) => size[c] - size[a]);
    return { id: "p-" + p.id, kind: "piece", name: p.id, note: p.name, stock: s.id, dims: [size[lAx], size[wAx], size[tAx]], axes: [lAx, wAx, tAx], pos: [b[0], b[2], b[4]] };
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
  return { format: "workshop/1", id: P.id, name: P.title, updated, room, stock, items: [...items, ...things], steps, cut: { kerf: 4, trim: 0, rotate: false } };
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
    room: { w: 2605, d: 3400, h: 2450, slope: "none", h1: 2450, walls: { back: true, left: true, right: false, front: false } }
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
