// Workshop: set up a room at real size and design with boards (1 unit = 1 mm).
// Room coordinates as everywhere on the site: x along the back wall from the left wall,
// y up from the floor, z out from the back wall. Every board is an axis-aligned box.
// Designs are saved in this browser (localStorage) and can be exported as .json files.
import * as THREE from "three";
import { OrbitControls } from "three/addons/OrbitControls.js";
import { DESIGNS } from "../designs/index.js";
import { packSheets as packS, packBars as packB, cutOrder, cutSize } from "./cutting.js";
import { isDark, recolour, onTheme } from "./theme3d.js";
import { roomShell, placeProblem, KINDS, WALLS, SURFACES, wallLength } from "./room.js";
import { hardwareOf, drillList, withDefaults, FACE, EDGE, surfaceOf, tapeFace, TAPE_EDGES } from "./hardware.js";

const root = document.getElementById("workshop");
const $ = s => root.querySelector(s);
const stage = $(".w-stage"), labelLayer = $(".w-labels");
const DEG = Math.PI / 180, AX = ["x", "y", "z"];
let tab = "room", activeStep = 0;       // which panel tab is open; the step shown while it is "steps"
const V3 = (a = 0, b = 0, c = 0) => new THREE.Vector3(a, b, c);
const r1 = v => Math.round(v * 10) / 10;
const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const uid = () => Math.random().toString(36).slice(2, 9);

// ---------------- the wood list ----------------
const STOCK = [
  { id: "spaan-wit-18", name: "Spaanplaat wit 18", kind: "sheet", t: 18, w: 1250, l: 2500, color: "#f2f1ec", note: "as bought for the fridge cupboard" },
  { id: "osb3-18", name: "OSB/3 18", kind: "sheet", t: 18, w: 1250, l: 2500, color: "#d9b26e", note: "as bought for the stud wall" },
  { id: "multiplex-18", name: "Multiplex berken 18", kind: "sheet", t: 18, w: 1220, l: 2500, color: "#e4cb9c", note: "typical size: check on the shelf" },
  { id: "mdf-18", name: "MDF 18", kind: "sheet", t: 18, w: 1220, l: 2440, color: "#b89d79", note: "typical size: check on the shelf" },
  { id: "vuren-44x94", name: "Vuren 44 × 94", kind: "timber", t: 44, w: 94, l: 3000, color: "#e9d2a0", note: "as bought for the stud wall" },
  { id: "vuren-44x69", name: "Vuren 44 × 69", kind: "timber", t: 44, w: 69, l: 3000, color: "#ebd5a6", note: "typical size: check on the shelf" },
  { id: "lat-22x44", name: "Vuren lat 22 × 44", kind: "timber", t: 22, w: 44, l: 2400, color: "#eed9ad", note: "typical size: check on the shelf" }
];
const newDesign = name => ({
  format: "workshop/1", id: uid(), name, updated: Date.now(),
  room: { w: 3000, d: 2500, h: 2500, slope: "none", h1: 2500, walls: { back: true, left: true, right: true, front: false } },
  stock: STOCK.map(s => ({ ...s })),
  items: [],
  steps: []
});

// ---------------- saving in the browser ----------------
const LS = {
  all() { try { return JSON.parse(localStorage.getItem("workshop:designs") || "{}"); } catch (e) { return {}; } },
  put(d) { const a = LS.all(); a[d.id] = d; try { localStorage.setItem("workshop:designs", JSON.stringify(a)); localStorage.setItem("workshop:current", d.id); } catch (e) { toast("Couldn't save in this browser: " + e.message); } },
  drop(id) { const a = LS.all(); delete a[id]; localStorage.setItem("workshop:designs", JSON.stringify(a)); },
  current() { return localStorage.getItem("workshop:current"); }
};
let D = LS.all()[LS.current()] || Object.values(LS.all()).sort((a, b) => b.updated - a.updated)[0] || newDesign("My first room");

// ---------------- sizes of things ----------------
const stockOf = it => D.stock.find(s => s.id === it.stock);
function sizeOf(it) {
  if (it.kind === "piece") { const s = [0, 0, 0]; it.axes.forEach((a, i) => { s[a] = it.dims[i]; }); return s; }
  if (it.kind === "pipe") { const s = [it.dia, it.dia, it.dia]; s[it.axis] = it.len; return s; }
  return it.size.slice();
}
const boundsOf = it => { const s = sizeOf(it); return [0, 1, 2].map(a => [it.pos[a], it.pos[a] + s[a]]); };
const hAt = (x, z) => {
  const R = D.room;
  if (R.slope === "x") return R.h + (R.h1 - R.h) * Math.min(1, Math.max(0, x / R.w));
  if (R.slope === "z") return R.h + (R.h1 - R.h) * Math.min(1, Math.max(0, z / R.d));
  return R.h;
};
const fmtDims = it => it.kind === "pipe" ? `Ø${r1(it.dia)} × ${r1(it.len)}` : (it.kind === "piece" ? it.dims : sizeOf(it)).map(r1).join(" × ");

// ---------------- renderer ----------------
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
catch (e) { root.classList.add("w-fail"); throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.appendChild(renderer.domElement);
// colours for light and dark (theme.js and the switch in the menu say which); COL is the one in use
const PAL = {
  dark: { hemiG: 0x40382f, person: 0x8fa3bd, floor: 0x3a3732, wall: 0x6f6c66, grid: 0x58534b, grid1: 0x6e685e, ceil: 0x7f9cc4, edge: 0x22282f, sel: 0x3b6fff, bad: 0xff5a2a, ink: 0xe6ebf1, obst: 0x7d8792, pipe: 0xb07a52, glass: 0x9cc6e8, s_plaster: 0x6f6c66, s_osb: 0x8d8a83, s_brick: 0x8a6a5e, s_wood: 0x8a7a62, s_floor: 0x3a3732 },
  light: { hemiG: 0x9a8f80, person: 0x9fb3cc, floor: 0xd4ccbf, wall: 0xf0ece4, grid: 0xc2b9ab, grid1: 0xa39887, ceil: 0xa9c1e2, edge: 0x4c5664, sel: 0x1f56c9, bad: 0xe0552a, ink: 0x1b2430, obst: 0xa9b2bc, pipe: 0xc4875a, glass: 0xa9d2f2, s_plaster: 0xf0ece4, s_osb: 0xe9e3d6, s_brick: 0xcaa596, s_wood: 0xd9c7a6, s_floor: 0xd4ccbf }
};
let dark = isDark();
const COL = Object.assign({}, dark ? PAL.dark : PAL.light);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 20, 80000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 150; controls.maxDistance = 30000;
controls.maxPolarAngle = Math.PI * 0.62;
controls.screenSpacePanning = true;
const hemi = new THREE.HemisphereLight(0xffffff, COL.hemiG, dark ? 1.4 : 1.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff6ea, dark ? 1.2 : 1.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 4;
scene.add(sun, sun.target);
const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.85 }, o));
const edgeMat = new THREE.LineBasicMaterial({ color: COL.edge, transparent: true, opacity: 0.6 });
const inkLine = new THREE.LineBasicMaterial({ color: COL.ink, depthTest: false, transparent: true });
const fixLine = new THREE.LineBasicMaterial({ color: COL.bad, depthTest: false, transparent: true });
const lineObj = (pts, m) => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), m); l.renderOrder = 10; return l; };

// ---------------- labels over the canvas ----------------
const labels = new Set();
function label(html, cls, getPos, show = () => true) {
  const el = document.createElement("div");
  el.className = "lbl " + cls; el.innerHTML = html;
  labelLayer.appendChild(el);
  const L = { el, getPos, show }; labels.add(L); return L;
}
const dropLabel = L => { if (L) { L.el.remove(); labels.delete(L); } };
const tv = V3();
function placeLabels() {
  const w = stage.clientWidth, h = stage.clientHeight;
  labels.forEach(L => {
    if (!L.show()) { L.el.style.display = "none"; return; }
    L.getPos(tv); tv.project(camera);
    if (tv.z > 1 || Math.abs(tv.x) > 1.2 || Math.abs(tv.y) > 1.2) { L.el.style.display = "none"; return; }
    L.el.style.display = "";
    L.el.style.transform = `translate(${(tv.x + 1) / 2 * w}px, ${(1 - tv.y) / 2 * h}px) translate(-50%, -50%)`;
  });
}
const ui = { labels: true, ceiling: true, person: true, hardware: true, measure: false, grid: 10 };

// ---------------- the room ----------------
const roomG = new THREE.Group(); scene.add(roomG);
let roomLabels = [];
function quad(p, inward, mat) {
  // p: 4 corners in order; flips the winding so the face shows from inside the room only
  const g = new THREE.BufferGeometry().setFromPoints([p[0], p[1], p[2], p[0], p[2], p[3]]);
  g.computeVertexNormals();
  const n = V3().fromBufferAttribute(g.attributes.normal, 0);
  if (n.dot(inward) < 0) { g.setFromPoints([p[0], p[2], p[1], p[0], p[3], p[2]]); g.computeVertexNormals(); }
  const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m;
}
const wallMeshes = [];
let ceilMesh = null, shell = { faces: [], boxes: [] };
const unitEdgesRoom = new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1));
function buildRoom() {
  roomG.clear(); wallMeshes.length = 0;
  roomLabels.forEach(dropLabel); roomLabels = [];
  const { w, d } = D.room;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(w, d), std(COL.floor, { roughness: 0.95 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(w / 2, 0, d / 2); floor.receiveShadow = true;
  floor.userData.tip = "floor"; roomG.add(floor); wallMeshes.push(floor);
  // grid: 100 mm faint, 1 m stronger
  const fine = [], bold = [];
  for (let x = 0; x <= w; x += 100) (x % 1000 ? fine : bold).push(x, 0.6, 0, x, 0.6, d);
  for (let z = 0; z <= d; z += 100) (z % 1000 ? fine : bold).push(0, 0.6, z, w, 0.6, z);
  [[fine, COL.grid, 0.35], [bold, COL.grid1, 0.7]].forEach(([a, c, o]) => {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(a, 3));
    roomG.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: c, transparent: true, opacity: o })));
  });
  const P = (x, y, z) => V3(x, y, z);
  // the outline of the plain room, so a hidden wall still shows where it is
  [[P(0, 0, 0), P(w, 0, 0), P(w, hAt(w, 0), 0), P(0, hAt(0, 0), 0)], [P(0, 0, 0), P(0, 0, d), P(0, hAt(0, d), d), P(0, hAt(0, 0), 0)],
   [P(w, 0, 0), P(w, 0, d), P(w, hAt(w, d), d), P(w, hAt(w, 0), 0)], [P(0, 0, d), P(w, 0, d), P(w, hAt(w, d), d), P(0, hAt(0, d), d)]].forEach(p => {
    const outline = lineObj([...p, p[0]], new THREE.LineBasicMaterial({ color: COL.grid1, transparent: true, opacity: 0.6 }));
    outline.renderOrder = 0; roomG.add(outline);
  });
  // walls, with their windows, doors, recesses and build-outs (room.js)
  shell = roomShell(D.room);
  const mats = {};
  const matOf = c => mats[c] || (mats[c] = c === "glass" ? std(COL.glass, { transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide, roughness: 0.1 }) : std(COL["s_" + c] || COL.wall, { roughness: 0.95 }));
  shell.faces.forEach(f => {
    const m = quad(f.quad.map(a => P(...a)), V3(...f.inward), matOf(f.c));
    m.userData.tip = f.name; m.castShadow = !f.glass; roomG.add(m); if (!f.glass) wallMeshes.push(m);
  });
  // feature edges, so reveals and sills read clearly
  shell.boxes.forEach(b => { const [x0, x1, y0, y1, z0, z1] = b.box; const e = new THREE.LineSegments(unitEdgesRoom, new THREE.LineBasicMaterial({ color: COL.grid1, transparent: true, opacity: 0.7 })); e.scale.set(x1 - x0, y1 - y0, z1 - z0); e.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); roomG.add(e); });
  ceilMesh = quad([P(0, hAt(0, 0), 0), P(w, hAt(w, 0), 0), P(w, hAt(w, d), d), P(0, hAt(0, d), d)], V3(0, -1, 0),
    std(COL.ceil, { transparent: true, opacity: 0.28, depthWrite: false }));
  ceilMesh.userData.tip = "ceiling"; ceilMesh.visible = ui.ceiling; roomG.add(ceilMesh);
  // room sizes along the floor edges
  roomLabels.push(label(`${w}`, "rdim", v => v.set(w / 2, 0, d + 60)), label(`${d}`, "rdim", v => v.set(w + 60, 0, d / 2)));
  const hs = D.room.slope === "none" ? `${D.room.h}` : `${D.room.h} → ${D.room.h1}`;
  roomLabels.push(label(`ceiling ${hs}`, "rdim", v => v.set(0, hAt(0, 0), 0), () => ui.ceiling));
  sun.position.set(w * 0.8 + 2500, 7000, d + 5000);
  sun.target.position.set(w / 2, 0, d / 2);
  const s = Math.max(w, d) * 0.9 + 1500;
  Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s, near: 500, far: 30000 });
  sun.shadow.camera.updateProjectionMatrix();
  person.position.set(Math.min(350, w / 2), 0, Math.max(d - 350, d / 2));   // front-left corner, out of the way
}

// ---------------- reference person, 1.80 m ----------------
const person = new THREE.Group();
{
  const m = std(COL.person, { roughness: 0.7 });
  const add = (geo, x, y) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, 0); o.castShadow = true; o.userData.tip = "reference person, 1.80 m"; person.add(o); };
  add(new THREE.CylinderGeometry(65, 55, 860, 16), -100, 430); add(new THREE.CylinderGeometry(65, 55, 860, 16), 100, 430);
  add(new THREE.BoxGeometry(400, 600, 230), 0, 1160);
  add(new THREE.CylinderGeometry(50, 45, 640, 12), -250, 1140); add(new THREE.CylinderGeometry(50, 45, 640, 12), 250, 1140);
  add(new THREE.CylinderGeometry(45, 45, 90, 12), 0, 1500);
  add(new THREE.SphereGeometry(105, 20, 14), 0, 1695);
  person.rotation.y = -0.6;
  scene.add(person);
}
label("1.80 m", "rdim", v => v.set(person.position.x, 1890, person.position.z), () => ui.person && person.visible);

// ---------------- the things in the room ----------------
const unitBox = new THREE.BoxGeometry(1, 1, 1), unitEdges = new THREE.EdgesGeometry(unitBox);
const unitCyl = [0, 1, 2].map(a => {
  const g = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
  if (a === 0) g.rotateZ(Math.PI / 2); if (a === 2) g.rotateX(Math.PI / 2);
  return g;
});
const objs = new Map();      // id → { mesh, mat, lbl }
function makeObj(it) {
  const color = it.kind === "piece" ? (stockOf(it)?.color || "#cccccc") : (it.kind === "pipe" ? COL.pipe : COL.obst);
  const mat = std(color, it.kind === "box" ? { transparent: true, opacity: 0.82 } : (it.kind === "pipe" ? { roughness: 0.4, metalness: 0.4 } : {}));
  const geo = it.kind === "pipe" ? unitCyl[it.axis] : unitBox;
  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.userData.id = it.id;
  if (it.kind !== "pipe") mesh.add(new THREE.LineSegments(unitEdges, edgeMat));
  scene.add(mesh);
  const o = { mesh, mat, kind: it.kind, axis: it.axis };
  o.lbl = label("", "name", v => v.copy(o.mesh.position).setY(o.mesh.position.y + o.mesh.scale.y / 2 + 40), () => ui.labels && D.items.some(i => i.id === it.id));
  objs.set(it.id, o);
  return o;
}
function syncAll() {
  // make, update and remove meshes so they match D.items
  const ids = new Set(D.items.map(i => i.id));
  objs.forEach((o, id) => { if (!ids.has(id)) { scene.remove(o.mesh); o.mat.dispose(); dropLabel(o.lbl); objs.delete(id); } });
  D.items.forEach(it => {
    let o = objs.get(it.id);
    if (o && (o.kind !== it.kind || o.axis !== it.axis)) { scene.remove(o.mesh); dropLabel(o.lbl); objs.delete(it.id); o = null; }
    if (!o) o = makeObj(it);
    const s = sizeOf(it);
    o.mesh.scale.set(...s);
    o.mesh.position.set(it.pos[0] + s[0] / 2, it.pos[1] + s[1] / 2, it.pos[2] + s[2] / 2);
    if (it.kind === "piece") o.mat.color.set(stockOf(it)?.color || "#cccccc");
    o.lbl.el.textContent = it.name;
  });
  checkIssues();
  refreshHardware();
  paintSelection();
  buildSelDims();
}
// ---------------- hardware: hinges, confirmats, shelf pins, handles (rules in D.hardware, maths in hardware.js) ----------------
let HW = { holes: [], fittings: [], parts: {}, problems: [], byRule: new Map() };
const hwGroup = new THREE.Group(); scene.add(hwGroup);
const hwCylGeo = new THREE.CylinderGeometry(1, 1, 1, 20);
const hwMat = { steel: std(0xb9c0c8, { metalness: 0.6, roughness: 0.35 }), dark: std(0x2a2f36, { roughness: 0.5 }), hole: new THREE.MeshBasicMaterial({ color: 0x15181c }), tape: std(0x5b8cff, { roughness: 0.6 }), white: std(0xf4f4f0, { roughness: 0.5 }), timber: std(0xd8b77e, { roughness: 0.8 }), fix: std(0xc2410c, { roughness: 0.5 }) };
const dirV = d => { const v = V3(); v.setComponent("xyz".indexOf(d[1]), d[0] === "+" ? 1 : -1); return v; };
function hwCyl(at, dir, r, len, mat, from = 0) {
  const d = dirV(dir), m = new THREE.Mesh(hwCylGeo, mat);
  m.scale.set(r, len, r);
  m.quaternion.setFromUnitVectors(V3(0, 1, 0), d);
  m.position.set(...at).addScaledVector(d, from + len / 2);
  return m;
}
function drawHardware() {
  hwGroup.clear();
  HW.fittings.forEach(f => {
    if (f.type === "box") { const m = new THREE.Mesh(unitBox, hwMat[f.c] || hwMat.steel); m.scale.set(f.b[1] - f.b[0], f.b[3] - f.b[2], f.b[5] - f.b[4]); m.position.set((f.b[0] + f.b[1]) / 2, (f.b[2] + f.b[3]) / 2, (f.b[4] + f.b[5]) / 2); hwGroup.add(m); }
    else if (f.type === "cyl") hwGroup.add(hwCyl(f.at, f.dir, f.r, f.len, hwMat[f.c] || hwMat.steel));
    else if (f.type === "cap") hwGroup.add(hwCyl(f.at, f.dir, 7, 3, hwMat.white || hwMat.steel));
    else if (f.type === "pin") hwGroup.add(hwCyl(f.at, f.dir, 2.5, 16, hwMat.steel));
    else if (f.type === "confirmat") { const out = (f.dir[0] === "+" ? "-" : "+") + f.dir[1]; hwGroup.add(hwCyl(f.at, out, 5.5, 1.6, hwMat.steel), hwCyl(f.at, f.dir, 3.5, f.len || 50, hwMat.steel)); }
  });
  HW.holes.forEach(h => { if (!h.what.startsWith("confirmat") && !h.what.startsWith("hinge cup")) hwGroup.add(hwCyl(h.at, h.dir, h.d / 2, 0.8, hwMat.hole, -0.5)); });
  // edge tape: a thin blue strip over each taped edge
  D.items.forEach(it => (it.kind === "piece" ? it.tape || [] : []).forEach(e => {
    const f = tapeFace(it, e), a = "xyz".indexOf(f[1]), b = boundsOf(it).map(r => r.slice());
    b[a] = f[0] === "+" ? [b[a][1], b[a][1] + 1] : [b[a][0] - 1, b[a][0]];
    const m = new THREE.Mesh(unitBox, hwMat.tape); m.scale.set(b[0][1] - b[0][0], b[1][1] - b[1][0], b[2][1] - b[2][0]); m.position.set(...b.map(r => (r[0] + r[1]) / 2)); hwGroup.add(m);
  }));
  hwGroup.visible = ui.hardware;
}
function refreshHardware() {
  // rules that point at a deleted piece go with it
  const ids = new Set(D.items.filter(i => i.kind === "piece").map(i => i.id));
  D.hardware = (D.hardware || []).filter(r => ["a", "b", "door", "side", "piece"].every(k => r[k] == null || ids.has(r[k]) || /^(wall:|floor)/.test(r[k])) && (r.pieces || []).every(id => ids.has(id)));
  HW = hardwareOf(D);
  drawHardware();
}
const pname = id => ({ "wall:back": "the back wall", "wall:left": "the left wall", "wall:right": "the right wall", floor: "the floor" })[id] || D.items.find(i => i.id === id)?.name || "?";
function ruleTitle(r) {
  const o = HW.byRule.get(r.id), n = o ? o.holes.length : 0;
  if (r.type === "hinge") return `Hinges · ${pname(r.door)} on ${pname(r.side)} · ${n / 3}`;
  if (r.type === "joint") return `Confirmats · ${pname(r.a)} + ${pname(r.b)} · ${n / 2}`;
  if (r.type === "pins") { const p = D.items.find(i => i.id === r.piece); return `Shelf-pin holes · ${pname(r.piece)}, ${p ? FACE[(r.face || "+") + "xyz"[p.axes[2]]] : ""} · ${n}`; }
  if (r.type === "handle") return `Handle · ${pname(r.door)}, ${withDefaults(r).c2c} c/c`;
  const nf = o ? o.fittings.length : 0;
  if (r.type === "bracket") return `Brackets · ${pname(r.a)} + ${pname(r.b)} · ${nf / 2}`;
  if (r.type === "legs") return `Legs · ${nf / 3} under ${(r.pieces || []).map(pname).join(", ")}`;
  if (r.type === "clips") return `Plinth clips · ${pname(r.piece)} · ${nf}`;
  if (r.type === "fitting") { const t = (r.items || [])[0]?.tip || r.buy || "fitting"; return `${t[0].toUpperCase()}${t.slice(1)} · ${r.piece ? pname(r.piece) : "loose"} · ${nf}`; }
  return `Hole Ø${withDefaults(r).d} · ${pname(r.piece)}`;
}
const RULE_FIELDS = {
  hinge: [["side", "Hangs on", "piece"], ["count", "Hinges (0 = by door height)"], ["ends", "First and last from the door ends"], ["cupIn", "Cup centre from the door edge"], ["plateBack", "Plate holes from the front edge"]],
  joint: [["count", "How many (0 = by length)"], ["ends", "First and last from the ends"], ["gap", "At most apart"], ["len", "Screw length (7 × …)"]],
  pins: [["face", "On the", "face"], ["from", "First hole from the board's end (0 = centred)"], ["count", "Holes per row"], ["pitch", "Every"], ["rows", "Rows, from the front edge (comma between)", "list"], ["d", "Ø"], ["depth", "Depth"]],
  handle: [["edge", "Near the", "edge"], ["in", "Holes in from that edge"], ["from", "First hole from the door's bottom or left end (0 = centred)"], ["c2c", "Hole spacing (c/c)"]],
  hole: [["d", "Ø"], ["depth", "Depth"]],
  bracket: [["at", "Positions from the left, bottom or front (comma; empty = spread out)", "list0"], ["count", "How many, when spread"], ["ends", "First and last from the ends, when spread"]],
  legs: [["x", "Legs from the left of the cupboard (comma; empty = auto)", "list0"], ["z", "Rows from the front (comma; empty = auto)", "list0"]],
  clips: []
};
function ruleForm(r) {
  const R = withDefaults(r), p = D.items.find(i => i.id === (r.piece || r.door)), pieces = D.items.filter(i => i.kind === "piece" && i.id !== r.door);
  const f = ([k, lbl, kind]) => {
    let input;
    if (kind === "piece") input = `<select data-k="${k}">${pieces.map(i => `<option value="${i.id}" ${i.id === R[k] ? "selected" : ""}>${esc(i.name)}</option>`).join("")}</select>`;
    else if (kind === "face") input = `<select data-k="${k}">${["+", "-"].map(s => `<option value="${s}" ${s === R.face ? "selected" : ""}>${p ? FACE[s + "xyz"[p.axes[2]]] : s}</option>`).join("")}</select>`;
    else if (kind === "edge") input = `<select data-k="${k}">${["left", "right", "top", "bottom"].map(s => `<option ${s === R.edge ? "selected" : ""}>${s}</option>`).join("")}</select>`;
    else input = `<input data-k="${k}" data-kind="${kind || "num"}" inputmode="decimal" value="${esc(kind === "list" || kind === "list0" ? (R[k] || []).join(", ") : R[k])}">`;
    return `<label>${lbl}${input}</label>`;
  };
  return `<details class="rule" data-rule="${r.id}"><summary>${esc(ruleTitle(r))}</summary><div class="rf">${(RULE_FIELDS[r.type] || []).map(f).join("")}${r.type === "fitting" ? `<p class="hint">${r.buy ? `Buy: ${esc(r.buy)}. ` : ""}Placed by hand${r.until ? ", taken off again later" : ""}: ask Claude to change it (workshop/API.md).</p>` : ""}</div>
    <button type="button" class="pbtn del" data-hwdel="${r.id}">Remove</button></details>`;
}
function hwPanel(it) {
  const mine = (D.hardware || []).filter(r => [r.a, r.b, r.door, r.side, r.piece].includes(it.id) || (r.pieces || []).includes(it.id));
  const tape = new Set(it.tape || []), A = "xyz";
  return `<section class="hw"><h3>Hardware and holes</h3>
    ${mine.length ? mine.map(ruleForm).join("") : `<p class="hint">None on this board yet.</p>`}
    <div class="btns"><button type="button" data-hw="hinge" title="Hinges on the board this door hangs on">＋ Hinges (it's a door)</button><button type="button" data-hw="joint" title="Confirmats into every board this one meets face to edge">＋ Confirmats to its neighbours</button>
      <button type="button" data-hw="pins">＋ Shelf-pin holes</button><button type="button" data-hw="handle">＋ Handle</button>
      <button type="button" data-hw="bracket" title="Steel corner brackets in the corners where other boards meet this one">＋ Corner brackets</button><button type="button" data-hw="wall" title="Brackets from this upright board to the back wall">＋ Brackets to the wall</button>
      <button type="button" data-hw="legs" title="Adjustable legs under this board and the boards level with it">＋ Legs under it</button><button type="button" data-hw="clips" title="Clips on the back of this plinth, one per front leg">＋ Plinth clips</button></div>
    <fieldset class="tape"><legend>Edge tape</legend>${TAPE_EDGES.map(e => { const f = tapeFace(it, e); return `<label><input type="checkbox" data-tape="${e}" ${tape.has(e) ? "checked" : ""}> ${EDGE[f]} <small>${r1(e[0] === "L" ? it.dims[1] : it.dims[0])}</small></label>`; }).join("")}</fieldset>
    ${HW.problems.length ? `<ul class="issues">${HW.problems.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}</section>`;
}
// what a new rule for this piece should be: the board a door hangs on, the boards it meets, …
function newRules(type, it) {
  const b = boundsOf(it), t = it.axes[2];
  if (type === "hinge") {
    // a board behind the door, at right angles to it, under one of its edges
    const cands = D.items.filter(o => o.kind === "piece" && o.id !== it.id && o.axes[2] !== t).map(o => {
      const c = boundsOf(o), tS = o.axes[2], u = 3 - t - tS;
      const behind = Math.min(Math.abs(c[t][1] - b[t][0]), Math.abs(c[t][0] - b[t][1]));
      const overlapU = Math.min(b[u][1], c[u][1]) - Math.max(b[u][0], c[u][0]);
      const edgeDist = Math.min(Math.abs(c[tS][0] - b[tS][0]), Math.abs(c[tS][1] - b[tS][1]));
      return { o, ok: behind < 40 && overlapU > (b[u][1] - b[u][0]) * 0.5 && edgeDist < 60, score: behind + edgeDist + (c[0][0] > b[0][0] ? 1 : 0) };
    }).filter(x => x.ok).sort((x, y) => x.score - y.score);
    if (!cands.length) throw new Error("No board found behind an edge of this door to hang it on. Put the door in front of the cupboard first.");
    return [{ type: "hinge", door: it.id, side: cands[0].o.id }];
  }
  if (type === "joint") {
    const done = new Set((D.hardware || []).filter(r => r.type === "joint").map(r => [r.a, r.b].sort().join("|")));
    const doors = new Set((D.hardware || []).filter(r => r.type === "hinge" || r.type === "handle").map(r => r.door));
    if (doors.has(it.id)) throw new Error("This is a door: it hangs on hinges, so it isn't screwed to its neighbours.");
    const out = D.items.filter(o => o.kind === "piece" && o.id !== it.id && !doors.has(o.id) && !done.has([it.id, o.id].sort().join("|")))
      .map(o => ({ type: "joint", a: it.id, b: o.id, id: "tmp" }))
      .filter(r => { const o = hardwareOf({ items: D.items, hardware: [r] }); return o.holes.length && !o.problems.length; })
      .map(({ id, ...r }) => r);
    if (!out.length) throw new Error("This board doesn't meet another one face to edge (or they're joined already).");
    return out;
  }
  if (type === "pins") {
    if (it.axes[0] !== 1 && it.axes[1] !== 1) throw new Error("Shelf-pin holes go in an upright board.");
    const W = it.dims[it.axes[0] === 1 ? 1 : 0];
    // the face that looks into the cupboard: the side with more of the other boards next to it
    const mid = (b[t][0] + b[t][1]) / 2, ins = [0, 1, 2].filter(a => a !== t);
    let lean = 0;
    D.items.forEach(o => {
      if (o.kind !== "piece" || o.id === it.id) return;
      const c = boundsOf(o);
      if (ins.every(a => Math.min(b[a][1], c[a][1]) - Math.max(b[a][0], c[a][0]) > 1)) lean += Math.sign((c[t][0] + c[t][1]) / 2 - mid);
    });
    return [{ type: "pins", piece: it.id, face: lean < 0 ? "-" : "+", rows: [37, Math.max(37, Math.round(W - 37))] }];
  }
  const doorsSet = () => new Set((D.hardware || []).filter(r => r.type === "hinge" || r.type === "handle").map(r => r.door));
  const insideFace = p => {
    const pb = boundsOf(p), pt = p.axes[2], m = (pb[pt][0] + pb[pt][1]) / 2, ins = [0, 1, 2].filter(a => a !== pt);
    let lean = 0;
    D.items.forEach(o => { if (o.kind !== "piece" || o.id === p.id) return; const c = boundsOf(o); if (ins.every(a => Math.min(pb[a][1], c[a][1]) - Math.max(pb[a][0], c[a][0]) > 1)) lean += Math.sign((c[pt][0] + c[pt][1]) / 2 - m); });
    return (lean < 0 ? "-" : "+") + "xyz"[pt];
  };
  if (type === "bracket") {
    // in the corners where another board's edge butts into a face (one board's face, the other's face beside it)
    const doors = doorsSet(), have = new Set((D.hardware || []).filter(r => r.type === "bracket").map(r => [r.a, r.b].sort().join("|")));
    const out = [];
    D.items.filter(o => o.kind === "piece" && o.id !== it.id && !doors.has(o.id) && !doors.has(it.id) && !have.has([it.id, o.id].sort().join("|"))).forEach(o => {
      [[it, o], [o, it]].some(([X, Y]) => {
        const bx = boundsOf(X), by = boundsOf(Y), k = X.axes[2], ty = Y.axes[2];
        if (ty === k) return false;
        let side = 0;
        if (Math.abs(by[k][0] - bx[k][1]) < 0.5) side = 1; else if (Math.abs(by[k][1] - bx[k][0]) < 0.5) side = -1;
        if (!side || [0, 1, 2].filter(a => a !== k).some(a => Math.min(bx[a][1], by[a][1]) - Math.max(bx[a][0], by[a][0]) < 1)) return false;
        // which of Y's faces: the one with at least 40 of X's face beyond it; under a shelf if both
        const room = ["-", "+"].filter(sg => sg === "+" ? bx[ty][1] - by[ty][1] >= 40 : by[ty][0] - bx[ty][0] >= 40);
        if (!room.length) return false;
        const sg = room.includes("-") && ty === 1 ? "-" : room[room.length - 1];
        out.push({ type: "bracket", a: X.id, faceA: (side > 0 ? "+" : "-") + "xyz"[k], b: Y.id, faceB: sg + "xyz"[ty] });
        return true;
      });
    });
    if (!out.length) throw new Error("No corners here: brackets go where another board's edge meets this board's face (doors left out).");
    return out;
  }
  if (type === "wall") {
    if (b[2][0] > 1) throw new Error("This board doesn't touch the back wall.");
    if (t === 2) throw new Error("Brackets to the wall go on an upright board standing out from the wall (a side), not one lying flat against it.");
    return [{ type: "bracket", a: it.id, faceA: insideFace(it), b: "wall:back", ends: 300 }];
  }
  if (type === "legs") {
    if (b[1][0] < 40) throw new Error("This board is on the floor: lift the cupboard first (legs are usually 100 mm).");
    // this board and every board at the same height that it touches, and so on
    const y0 = b[1][0], group = [it], near = (p, q) => [0, 2].every(a => Math.min(p[a][1], q[a][1]) - Math.max(p[a][0], q[a][0]) > -1);
    let grew = true;
    while (grew) { grew = false; D.items.forEach(o => { if (o.kind === "piece" && !group.includes(o) && Math.abs(boundsOf(o)[1][0] - y0) < 1 && group.some(g => near(boundsOf(g), boundsOf(o)))) { group.push(o); grew = true; } }); }
    return [{ type: "legs", pieces: group.map(g => g.id) }];
  }
  if (type === "clips") {
    if (!(D.hardware || []).some(r => r.type === "legs")) throw new Error("Add legs first: the clips sit on the legs.");
    return [{ type: "clips", piece: it.id }];
  }
  if (type === "handle") {
    if (t !== 2) throw new Error("A handle goes on a door facing the room.");
    const h = (D.hardware || []).find(r => r.type === "hinge" && r.door === it.id), side = h && D.items.find(i => i.id === h.side);
    const edge = side ? ((boundsOf(side)[0][0] + boundsOf(side)[0][1]) / 2 < (b[0][0] + b[0][1]) / 2 ? "right" : "left") : "right";
    return [{ type: "handle", door: it.id, edge }];
  }
}
function addRules(rules) {
  D.hardware = D.hardware || [];
  rules.forEach(r => {
    // a door that gets hinges isn't screwed to anything
    if (r.type === "hinge") D.hardware = D.hardware.filter(x => !(x.type === "joint" && (x.a === r.door || x.b === r.door)));
    D.hardware.push({ id: uid(), ...r });
  });
  syncAll(); renderInspector(); commit();
}


// ---------------- problems: overlaps, through a wall or the ceiling, longer than the stock ----------------
let issues = new Map();
function checkIssues() {
  issues = new Map();
  const add = (id, msg) => { if (!issues.has(id)) issues.set(id, []); issues.get(id).push(msg); };
  const B = D.items.map(it => [it, boundsOf(it)]);
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const [a, ba] = B[i], [b, bb] = B[j];
    if ([0, 1, 2].every(k => ba[k][0] < bb[k][1] - 0.5 && bb[k][0] < ba[k][1] - 0.5)) { add(a.id, `overlaps ${b.name}`); add(b.id, `overlaps ${a.name}`); }
  }
  const R = D.room;
  B.forEach(([it, b]) => {
    const pp = placeProblem(R, b, shell); if (pp) add(it.id, pp);
    shell.boxes.filter(x => x.solid).forEach(x => { if ([0, 1, 2].every(k => b[k][0] < x.box[2 * k + 1] - 0.5 && x.box[2 * k] < b[k][1] - 0.5)) add(it.id, `runs into the ${x.name}`); });
    const top = Math.min(...[b[0][0], b[0][1]].flatMap(x => [b[2][0], b[2][1]].map(z => hAt(x, z))));
    if (b[1][1] > top + 0.5) add(it.id, "pokes through the ceiling");
    if (it.kind === "piece") {
      const s = stockOf(it);
      const cs = cutSize(it);
      if (s && cs[0] > s.l) add(it.id, `longer than the stock (${s.l})`);
      if (s && s.kind === "sheet" && cs[1] > s.w) add(it.id, `wider than the sheet (${s.w})`);
      if (it.cutDims && (it.cutDims[0] < it.dims[0] || it.cutDims[1] < it.dims[1])) add(it.id, `cut size ${it.cutDims.map(r1).join(" × ")} is smaller than the piece`);
    }
  });
}

// ---------------- selection ----------------
let selId = null;
const selItem = () => D.items.find(i => i.id === selId);
function paintSelection() {
  const preview = tab === "steps" && (D.steps || []).length;
  objs.forEach((o, id) => {
    let bad = issues.has(id), sel = id === selId;
    if (o.kind === "piece") {
      const k = preview ? stepOfPiece(id) : -1, ghost = preview && (k < 0 || k > activeStep);
      o.mat.transparent = ghost; o.mat.opacity = ghost ? 0.12 : 1; o.mat.depthWrite = !ghost;
      o.lbl.el.style.opacity = ghost ? 0.35 : "";
      if (preview) { sel = k === activeStep; bad = false; }
    }
    o.mat.emissive.setHex(sel ? COL.sel : bad ? COL.bad : 0x000000);
    o.mat.emissiveIntensity = sel ? (bad ? 0.55 : 0.35) : bad ? 0.45 : 0;
    o.lbl.el.classList.toggle("sel", sel);
    o.lbl.el.classList.toggle("bad", bad);
  });
}
function select(id, showTab = true) {
  selId = id;
  paintSelection(); buildSelDims(); renderInspector();
  if (showTab && id) setTab("piece");
  renderLists(); renderCuts();
}
// size lines on the selected thing
let selDims = new THREE.Group(); scene.add(selDims);
let selLabels = [];
function buildSelDims() {
  selDims.clear(); selLabels.forEach(dropLabel); selLabels = [];
  const it = selItem(); if (!it) return;
  const b = boundsOf(it), o = 70;
  const [x0, x1] = b[0], [y0, y1] = b[1], [z0, z1] = b[2];
  const seg = (a, c, txt, at) => { selDims.add(lineObj([a, c], inkLine)); selLabels.push(label(txt, "dim", v => v.copy(at))); };
  seg(V3(x0, y0, z1 + o), V3(x1, y0, z1 + o), r1(x1 - x0), V3((x0 + x1) / 2, y0, z1 + o));
  seg(V3(x0 - o, y0, z1), V3(x0 - o, y1, z1), r1(y1 - y0), V3(x0 - o, (y0 + y1) / 2, z1));
  seg(V3(x1 + o, y0, z0), V3(x1 + o, y0, z1), r1(z1 - z0), V3(x1 + o, y0, (z0 + z1) / 2));
  [[V3(x0, y0, z1), V3(x0, y0, z1 + o + 20)], [V3(x1, y0, z1), V3(x1, y0, z1 + o + 20)], [V3(x0, y0, z1), V3(x0 - o - 20, y0, z1)], [V3(x0, y1, z1), V3(x0 - o - 20, y1, z1)],
   [V3(x1, y0, z0), V3(x1 + o + 20, y0, z0)], [V3(x1, y0, z1), V3(x1 + o + 20, y0, z1)]].forEach(([a, c]) => selDims.add(lineObj([a, c], inkLine)));
}

// ---------------- undo, redo, autosave ----------------
let hist = [JSON.stringify(D)], hi = 0;
function commit() {
  const prev = D.updated;
  D.updated = hist[hi] ? JSON.parse(hist[hi]).updated : prev;
  if (JSON.stringify(D) === hist[hi]) { D.updated = prev; return; }
  D.updated = Date.now();
  const s = JSON.stringify(D);
  hist = hist.slice(0, hi + 1); hist.push(s); if (hist.length > 200) hist.shift(); hi = hist.length - 1;
  LS.put(D);
  $("#w-saved").textContent = "saved in this browser";
  renderCuts();
}
function restore(s) {
  const keep = selId;
  D = JSON.parse(s);
  LS.put(D);
  buildRoom(); syncAll();
  select(D.items.some(i => i.id === keep) ? keep : null, false);
  renderAll();
}
const undo = () => { if (hi > 0) restore(hist[--hi]); };
const redo = () => { if (hi < hist.length - 1) restore(hist[++hi]); };
function loadDesign(d) {
  D = d; selId = null;
  hist = [JSON.stringify(D)]; hi = 0;
  LS.put(D);
  buildRoom(); syncAll(); renderAll(); view("3d");
}

// ---------------- placing things ----------------
function dropY(it, b = boundsOf(it)) {
  // the highest top under this thing's footprint, or the floor
  let y = 0;
  D.items.forEach(o => {
    if (o.id === it.id) return;
    const c = boundsOf(o);
    if (b[0][0] < c[0][1] - 0.5 && c[0][0] < b[0][1] - 0.5 && b[2][0] < c[2][1] - 0.5 && c[2][0] < b[2][1] - 0.5 && c[1][1] <= b[1][0] + 0.5) y = Math.max(y, c[1][1]);
  });
  return y;
}
function placeNew(it) {
  const s = sizeOf(it), R = D.room;
  it.pos = [Math.max(0, Math.round((R.w - s[0]) / 2)), 0, Math.max(0, Math.round(Math.min(R.d - s[2], R.d / 2 - s[2] / 2)))];
  // stack on whatever is already there
  let y = 0;
  D.items.forEach(o => { const c = boundsOf(o), b = boundsOf(it); if (b[0][0] < c[0][1] && c[0][0] < b[0][1] && b[2][0] < c[2][1] && c[2][0] < b[2][1]) y = Math.max(y, c[1][1]); });
  it.pos[1] = y;
  D.items.push(it);
  syncAll(); select(it.id); commit();
}
function cutPiece(stockId, L, W, name) {
  const s = D.stock.find(x => x.id === stockId); if (!s) return;
  const dims = s.kind === "sheet" ? [L, W, s.t] : [L, s.w, s.t];
  // lies flat: length along the wall, width out from it, thickness up
  placeNew({ id: uid(), kind: "piece", name: name || nextName(), stock: s.id, dims, axes: [0, 2, 1], pos: [0, 0, 0] });
}
const nextName = (base = "Piece") => { let n = 1; while (D.items.some(i => i.name === `${base} ${n}`)) n++; return `${base} ${n}`; };
function turn(it, axis) {
  // quarter turn around axis 0/1/2, keeping the centre where it is
  const s0 = sizeOf(it), c = [0, 1, 2].map(a => it.pos[a] + s0[a] / 2);
  const [a, b] = [0, 1, 2].filter(k => k !== axis);
  if (it.kind === "piece") it.axes = it.axes.map(k => k === a ? b : k === b ? a : k);
  else if (it.kind === "box") [it.size[a], it.size[b]] = [it.size[b], it.size[a]];
  else if (it.axis !== axis) it.axis = it.axis === a ? b : a;
  const s1 = sizeOf(it);
  it.pos = [0, 1, 2].map(k => Math.round(c[k] - s1[k] / 2));
  if (it.pos[1] < 0) it.pos[1] = 0;
  // turning next to a wall shouldn't push it through: slide it back in if it fits
  [[0, D.room.w], [2, D.room.d]].forEach(([a, lim]) => { if (s1[a] <= lim) it.pos[a] = Math.min(Math.max(it.pos[a], 0), lim - s1[a]); });
}

// ---------------- picking, dragging and snapping ----------------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
function rayAt(e) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera);
  return r;
}
const pickObj = e => { rayAt(e); return ray.intersectObjects([...objs.values()].map(o => o.mesh), false)[0] || null; };
const pickAny = e => { rayAt(e); return ray.intersectObjects([...[...objs.values()].map(o => o.mesh), ...wallMeshes, person], true).filter(h => h.object.visible)[0] || null; };
const mmPerPx = dist => 2 * dist * Math.tan(camera.fov * DEG / 2) / renderer.domElement.clientHeight;

function snapMove(it, pos, moving) {
  // round to the grid, then pull a face onto any nearby face (walls, floor, other things) within ~10 px
  const s = sizeOf(it), R = D.room;
  const dist = camera.position.distanceTo(V3(pos[0] + s[0] / 2, pos[1] + s[1] / 2, pos[2] + s[2] / 2));
  const tol = 10 * mmPerPx(dist);
  const out = pos.slice();
  moving.forEach(a => {
    if (ui.grid > 0) out[a] = Math.round(out[a] / ui.grid) * ui.grid;
    const targets = a === 0 ? [0, R.w] : a === 1 ? [0] : [0, R.d];
    D.items.forEach(o => { if (o.id !== it.id) { const b = boundsOf(o)[a]; targets.push(b[0], b[1]); } });
    shell.boxes.forEach(x => targets.push(x.box[2 * a], x.box[2 * a + 1]));
    let best = null, bd = tol;
    targets.forEach(t => {
      const raw = pos[a];
      [[raw, t], [raw + s[a], t - s[a]]].forEach(([edge, p]) => { const dd = Math.abs(edge - t); if (dd < bd) { bd = dd; best = p; } });
    });
    if (best !== null) out[a] = best;
  });
  // dragging stops at the walls (typed positions can still go anywhere, and get flagged)
  const lo = [0, 0, 0], hi = [R.w, 0, R.d];
  shell.boxes.filter(x => !x.solid).forEach(x => { lo[0] = Math.min(lo[0], x.box[0]); hi[0] = Math.max(hi[0], x.box[1]); lo[2] = Math.min(lo[2], x.box[4]); hi[2] = Math.max(hi[2], x.box[5]); });
  [0, 2].forEach(a => { if (moving.includes(a) && s[a] <= hi[a] - lo[a]) out[a] = Math.min(Math.max(out[a], lo[a]), hi[a] - s[a]); });
  if (out[1] < 0) out[1] = 0;
  return out.map(v => Math.round(v * 10) / 10);
}

let drag = null, downAt = null;
renderer.domElement.addEventListener("pointerdown", e => {
  downAt = [e.clientX, e.clientY];
  if (ui.measure || e.button !== 0 || tab === "steps") return;    // on the Steps tab a click puts a piece in the active step
  const h = pickObj(e);
  if (!h) return;
  const it = D.items.find(i => i.id === h.object.userData.id);
  if (!it) return;
  if (selId !== it.id) select(it.id);
  const vertical = e.shiftKey || e.altKey;
  const n = vertical ? V3().subVectors(camera.position, h.point).setY(0).normalize() : V3(0, 1, 0);
  drag = { it, start: it.pos.slice(), p0: h.point.clone(), plane: new THREE.Plane().setFromNormalAndCoplanarPoint(n, h.point), vertical, moved: false };
  controls.enabled = false;
  renderer.domElement.setPointerCapture(e.pointerId);
});
renderer.domElement.addEventListener("pointermove", e => {
  if (drag) {
    rayAt(e);
    const p = ray.ray.intersectPlane(drag.plane, V3());
    if (!p) return;
    const dv = p.sub(drag.p0);
    const raw = drag.vertical ? [drag.start[0], drag.start[1] + dv.y, drag.start[2]] : [drag.start[0] + dv.x, drag.start[1], drag.start[2] + dv.z];
    drag.it.pos = snapMove(drag.it, raw, drag.vertical ? [1] : [0, 2]);
    drag.moved = true;
    syncAll(); renderInspector(true);
    return;
  }
  if (e.buttons) return;
  hover(e);
});
renderer.domElement.addEventListener("pointerup", e => {
  const click = downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 5;
  if (drag) { controls.enabled = true; if (drag.moved) commit(); drag = null; return; }
  if (!click) return;
  if (ui.measure) { const s = measureSnap(e); if (s) addMeasurePoint(s); return; }
  if (tab === "steps") {
    const it = D.items.find(i => i.id === pickObj(e)?.object.userData.id);
    if (it && it.kind === "piece") {
      const S = stepsOf();
      if (S[activeStep]?.pieces.includes(it.id)) S[activeStep].pieces = S[activeStep].pieces.filter(p => p !== it.id);
      else addToStep(it.id, activeStep);
      commit(); renderSteps();
    }
    return;
  }
  if (!pickObj(e)) select(null);
});
const read = $("#w-read");
let hoverReq = null;
function hover(e) {
  if (hoverReq) return;
  hoverReq = requestAnimationFrame(() => {
    hoverReq = null;
    if (ui.measure) { meas.hover = measureSnap(e)?.p || null; return; }
    const h = pickAny(e);
    if (!h) { read.textContent = ""; return; }
    const it = D.items.find(i => i.id === h.object.userData.id);
    read.innerHTML = it ? `<b>${esc(it.name)}</b> ${esc(fmtDims(it))}${it.kind === "piece" ? " · " + esc(stockOf(it)?.name || "") : ""}${issues.has(it.id) ? ` · <em>${esc(issues.get(it.id).join(", "))}</em>` : ""}`
      : esc(h.object.userData.tip || "");
  });
}

// ---------------- tape measure ----------------
const toScreen = v => { const p = v.clone().project(camera), r = renderer.domElement.getBoundingClientRect(); return [(p.x + 1) / 2 * r.width, (1 - p.y) / 2 * r.height]; };
function measureSnap(e) {
  const r = rayAt(e), mx = e.clientX - r.left, my = e.clientY - r.top;
  let best = null, bd = 10;
  const tryPt = (p, what) => { const [sx, sy] = toScreen(p), d = Math.hypot(sx - mx, sy - my); if (d < bd) { bd = d; best = { p, what }; } };
  D.items.forEach(it => { const b = boundsOf(it); for (const x of b[0]) for (const y of b[1]) for (const z of b[2]) tryPt(V3(x, y, z), it.name); });
  const R = D.room;
  for (const x of [0, R.w]) for (const z of [0, R.d]) { tryPt(V3(x, 0, z), "room corner"); tryPt(V3(x, hAt(x, z), z), "ceiling corner"); }
  shell.boxes.forEach(f => { const b = f.box; for (const x of [b[0], b[1]]) for (const y of [b[2], b[3]]) for (const z of [b[4], b[5]]) tryPt(V3(x, y, z), f.name); });
  if (best) return best;
  const h = pickAny(e); if (!h) return null;
  const p = h.point.clone(), tol = 10 * mmPerPx(h.distance);
  const it = D.items.find(i => i.id === h.object.userData.id);
  if (it) boundsOf(it).forEach((b, a) => b.forEach(t => { if (Math.abs(p.getComponent(a) - t) < tol) p.setComponent(a, t); }));
  else { [[0, 0], [0, R.w], [1, 0], [2, 0], [2, R.d]].forEach(([a, t]) => { if (Math.abs(p.getComponent(a) - t) < tol) p.setComponent(a, t); }); }
  return { p, what: it ? it.name : (h.object.userData.tip || "") };
}
const meas = { pts: [], what: [], dots: [], line: null, lbl: null, hover: null };
label("", "mdot hover", v => v.copy(meas.hover || V3()), () => ui.measure && !!meas.hover);
function clearMeasure() {
  meas.pts = []; meas.what = []; meas.dots.forEach(dropLabel); meas.dots = [];
  if (meas.line) { scene.remove(meas.line); meas.line = null; }
  dropLabel(meas.lbl); meas.lbl = null;
  read.innerHTML = ui.measure ? "<b>Tape measure</b> Click a first point. Corners and edges snap." : "";
}
function addMeasurePoint({ p, what }) {
  if (meas.pts.length === 2) clearMeasure();
  meas.pts.push(p.clone()); meas.what.push(what);
  const q = p.clone();
  meas.dots.push(label("", "mdot", v => v.copy(q), () => ui.measure));
  if (meas.pts.length < 2) { read.innerHTML = "<b>Tape measure</b> Now click the second point."; return; }
  const [a, b] = meas.pts, d = a.distanceTo(b), mid = a.clone().add(b).multiplyScalar(0.5);
  meas.line = lineObj([a, b], fixLine); scene.add(meas.line);
  meas.lbl = label(`${r1(d)} mm`, "dim meas", v => v.copy(mid), () => ui.measure);
  read.innerHTML = `<b>${r1(d)} mm</b> ${esc(meas.what.filter(Boolean).join(" → "))} · along the wall ${r1(Math.abs(b.x - a.x))} · up ${r1(Math.abs(b.y - a.y))} · out ${r1(Math.abs(b.z - a.z))}`;
}

// ---------------- camera ----------------
let camTw = null;
function view(kind) {
  const R = D.room, it = kind === "sel" ? selItem() : null;
  let ctr, rad;
  if (it) { const b = boundsOf(it); ctr = V3(...b.map(x => (x[0] + x[1]) / 2)); rad = Math.max(300, Math.hypot(...b.map(x => x[1] - x[0])) / 2); }
  else { ctr = V3(R.w / 2, Math.max(R.h, R.h1) / 2.4, R.d / 2); rad = Math.hypot(R.w, R.d, Math.max(R.h, R.h1)) / 2; }
  const dir = { "3d": V3(0.55, 0.55, 1), front: V3(0, 0.08, 1), top: V3(0, 1, 0.02), side: V3(1, 0.08, 0), sel: camera.position.clone().sub(controls.target) }[kind].normalize();
  const vf = camera.fov * DEG / 2, hf = Math.atan(Math.tan(vf) * camera.aspect);
  const pos = ctr.clone().addScaledVector(dir, rad / Math.sin(Math.min(vf, hf)) * 1.08);
  camTw = { p0: camera.position.clone(), t0: controls.target.clone(), p1: pos, t1: ctr, start: performance.now(), dur: 600 };
}
controls.addEventListener("start", () => { camTw = null; });

// ---------------- panel: tabs ----------------
function setTab(t) {
  tab = t;
  root.querySelectorAll("[data-tab]").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tab === t)));
  root.querySelectorAll("[data-pane]").forEach(p => { p.hidden = p.dataset.pane !== t; });
  if (t === "steps") renderSteps(); else paintSelection();
}
root.querySelectorAll("[data-tab]").forEach(b => b.addEventListener("click", () => setTab(b.dataset.tab)));
const num = (v, min = 0) => { const n = parseFloat(String(v).replace(",", ".")); return isFinite(n) ? Math.max(min, Math.round(n * 10) / 10) : null; };

// ---------------- panel: room ----------------
function renderRoom() {
  const R = D.room;
  const f = $("#w-room");
  f.innerHTML = `
    <div class="row3"><label>Along the back wall<input name="w" inputmode="decimal" value="${R.w}"></label>
    <label>Out from it<input name="d" inputmode="decimal" value="${R.d}"></label>
    <label>Ceiling height<input name="h" inputmode="decimal" value="${R.h}"></label></div>
    <label>Ceiling<select name="slope"><option value="none">flat</option><option value="x">slopes along the back wall (left → right)</option><option value="z">slopes out from the back wall</option></select></label>
    <label class="h1" ${R.slope === "none" ? "hidden" : ""}>Height at the ${R.slope === "x" ? "right" : "front"} end<input name="h1" inputmode="decimal" value="${R.h1}"></label>
    <fieldset class="walls"><legend>Walls shown</legend>${WALLS.map(k => `<label><input type="checkbox" name="wall-${k}" ${R.walls[k] ? "checked" : ""}>${k}</label>`).join("")}</fieldset>
    <fieldset class="surf"><legend>Wall finish</legend>${WALLS.map(k => `<label>${k}<select name="surf-${k}">${SURFACES.map(c => `<option ${(R.surface?.[k] || "plaster") === c ? "selected" : ""}>${c}</option>`).join("")}</select></label>`).join("")}</fieldset>
    <p class="hint">The left wall is x = 0 and the back wall z = 0. Positions on the Piece tab are measured from those two and the floor.</p>
    <h3>In the walls</h3>
    <p class="hint">Windows, doors, recesses (the wall further back, like an open bay) and build-outs (the wall further forward, like a boxed-in pipe). Along the back and front walls is measured from the left wall; along the left and right walls from the back wall.</p>
    <div class="feats">${(R.features || []).map(featRow).join("") || `<p class="hint">Nothing yet.</p>`}</div>
    <div class="row3 addf">${Object.entries(KINDS).map(([k, t]) => `<button type="button" data-addf="${k}">+ ${t.split(" (")[0]}</button>`).join("")}</div>`;
  f.slope.value = R.slope;
}
function featRow(fe) {
  const n = (k, v, t) => `<label>${t}<input data-fk="${k}" inputmode="decimal" value="${v ?? ""}"></label>`;
  const opening = fe.kind === "window" || fe.kind === "door";
  return `<details class="feat" data-fid="${fe.id}" ${fe.id === openFeat ? "open" : ""}><summary>${esc(fe.name || KINDS[fe.kind])}${fe.guess ? ' <span class="tag">guess</span>' : ""}<small>${fe.wall} wall · ${Math.abs(fe.a[1] - fe.a[0])} × ${fe.y[1] - fe.y[0]} · ${fe.kind === "buildout" ? "out" : "in"} ${fe.depth || 0}</small></summary>
    <label>Name<input data-fk="name" value="${esc(fe.name || "")}"></label>
    <div class="row3"><label>Kind<select data-fk="kind">${Object.entries(KINDS).map(([k, t]) => `<option value="${k}" ${k === fe.kind ? "selected" : ""}>${t}</option>`).join("")}</select></label>
    <label>Wall<select data-fk="wall">${WALLS.map(k => `<option ${k === fe.wall ? "selected" : ""}>${k}</option>`).join("")}</select></label>
    <label>Finish<select data-fk="c"><option value="">same as wall</option>${SURFACES.map(c => `<option ${fe.c === c ? "selected" : ""}>${c}</option>`).join("")}</select></label></div>
    <div class="row3">${n("a0", fe.a[0], "From (along)")}${n("a1", fe.a[1], "To (along)")}${n("depth", fe.depth, fe.kind === "buildout" ? "Sticks out" : "Depth into wall")}</div>
    <div class="row3">${n("y0", fe.y[0], fe.kind === "window" ? "Sill height" : "Bottom")}${n("y1", fe.y[1], "Top")}${fe.kind === "window" ? n("glass", fe.glass, "Glass back") : ""}</div>
    ${fe.kind === "window" ? `<div class="row3">${n("sillOut", fe.sill?.out, "Sill sticks out")}${n("sillT", fe.sill?.t, "Sill thick")}${n("sillOver", fe.sill?.over, "Sill past sides")}</div>` : ""}
    ${fe.kind === "door" ? `<label class="chk"><input type="checkbox" data-fk="open" ${fe.open ? "checked" : ""}>open doorway (no door leaf)</label>` : ""}
    <label>Note<input data-fk="note" value="${esc(fe.note || "")}"></label>
    <div class="row3"><label class="chk"><input type="checkbox" data-fk="guess" ${fe.guess ? "checked" : ""}>sizes are a guess</label><span></span><button type="button" data-delf>Remove</button></div>
  </details>`;
}
let openFeat = null;
const FEAT_NEW = {
  window: R => ({ wall: "right", a: [200, 1400], y: [900, 2100], depth: 200, sill: { out: 30, t: 20 } }),
  door: R => ({ wall: "front", a: [200, 1130], y: [0, 2115], depth: 150 }),
  recess: R => ({ wall: "back", a: [0, 700], y: [0, 1180], depth: 150 }),
  buildout: R => ({ wall: "back", a: [0, 300], y: [0, R.h], depth: 150 })
};
$("#w-room").addEventListener("click", e => {
  const R = D.room, add = e.target.closest("[data-addf]"), del = e.target.closest("[data-delf]");
  if (add) {
    const k = add.dataset.addf, fe = Object.assign({ id: uid(), name: nextFeatName(KINDS[k].split(" (")[0]), kind: k }, FEAT_NEW[k](R));
    R.features = [...(R.features || []), fe]; openFeat = fe.id;
  } else if (del) {
    const id = del.closest("[data-fid]").dataset.fid; R.features = (R.features || []).filter(x => x.id !== id);
  } else return;
  buildRoom(); syncAll(); renderRoom(); commit();
});
$("#w-room").addEventListener("toggle", e => { if (e.target.matches?.("details.feat")) { if (e.target.open) openFeat = e.target.dataset.fid; else if (openFeat === e.target.dataset.fid) openFeat = null; } }, true);
const nextFeatName = base => { let n = 1; while ((D.room.features || []).some(f => f.name === `${base} ${n}`)) n++; return `${base} ${n}`; };
function changeFeat(t) {
  const fe = (D.room.features || []).find(x => x.id === t.closest("[data-fid]").dataset.fid), k = t.dataset.fk, v = t.value;
  if (!fe) return;
  const nv = num(v, -1e6);
  if (k === "name") fe.name = v.trim() || fe.name;
  else if (k === "note") { if (v.trim()) fe.note = v.trim(); else delete fe.note; }
  else if (k === "guess" || k === "open") { if (t.checked) fe[k] = true; else delete fe[k]; }
  else if (k === "kind") { fe.kind = v; if (v === "window" && !fe.sill) fe.sill = { out: 0, t: 20 }; if (v !== "window") { delete fe.sill; delete fe.glass; } if (v !== "door") delete fe.open; }
  else if (k === "wall") fe.wall = v;
  else if (k === "c") { if (v) fe.c = v; else delete fe.c; }
  else if (nv === null) return;
  else if (k === "a0" || k === "a1") fe.a[k === "a0" ? 0 : 1] = Math.min(Math.max(nv, 0), wallLength(D.room, fe.wall));
  else if (k === "y0" || k === "y1") fe.y[k === "y0" ? 0 : 1] = Math.max(nv, 0);
  else if (k === "depth") fe.depth = Math.max(nv, 0);
  else if (k === "glass") fe.glass = Math.max(nv, 0);
  else if (k.startsWith("sill")) { fe.sill = fe.sill || {}; fe.sill[k.slice(4).toLowerCase()] = Math.max(nv, 0); }
  if (fe.a[0] > fe.a[1]) fe.a.reverse();
  if (fe.y[0] > fe.y[1]) fe.y.reverse();
  openFeat = fe.id;
}
$("#w-room").addEventListener("change", e => {
  const f = e.currentTarget, R = D.room, n = e.target.name;
  if (["w", "d", "h", "h1"].includes(n)) { const v = num(f[n].value, 100); if (v) R[n] = v; if (n === "h" && R.slope === "none") R.h1 = R.h; }
  else if (n === "slope") { R.slope = f.slope.value; if (R.slope === "none") R.h1 = R.h; }
  else if (n.startsWith("wall-")) R.walls[n.slice(5)] = e.target.checked;
  else if (n.startsWith("surf-")) R.surface = Object.assign({}, R.surface, { [n.slice(5)]: e.target.value });
  else if (e.target.dataset.fk) changeFeat(e.target);
  else return;
  buildRoom(); syncAll(); renderRoom(); commit();
});
$("[data-act=add-box]").addEventListener("click", () => placeNew({ id: uid(), kind: "box", name: nextName("Obstacle"), size: [600, 600, 600], pos: [0, 0, 0] }));
$("[data-act=add-pipe]").addEventListener("click", () => placeNew({ id: uid(), kind: "pipe", name: nextName("Pipe"), axis: 1, dia: 22, len: 1500, pos: [0, 0, 0] }));

// ---------------- panel: wood ----------------
function renderWood() {
  const sel = $("#w-cut [name=stock]"), keep = sel.value;
  sel.innerHTML = D.stock.map(s => `<option value="${s.id}">${esc(s.name)} · ${s.kind === "sheet" ? `${s.l} × ${s.w}` : `${s.l} long`}</option>`).join("");
  if (D.stock.some(s => s.id === keep)) sel.value = keep;
  cutFields();
  $("#w-stock").innerHTML = D.stock.map(s => {
    const used = D.items.filter(i => i.stock === s.id).length;
    return `<li><i style="background:${esc(s.color)}"></i><div><b>${esc(s.name)}</b><small>${s.kind === "sheet" ? `sheet ${s.l} × ${s.w}, ${s.t} thick` : `${s.t} × ${s.w}, ${s.l} long`}${s.note ? ` · ${esc(s.note)}` : ""}${used ? ` · ${used} cut` : ""}</small></div>${used ? "" : `<button type="button" data-del-stock="${s.id}" aria-label="Remove ${esc(s.name)}">×</button>`}</li>`;
  }).join("");
}
function cutFields() {
  const s = D.stock.find(x => x.id === $("#w-cut [name=stock]").value);
  const f = $("#w-cut");
  f.querySelector(".wfield").hidden = !s || s.kind !== "sheet";
  f.querySelector(".tinfo").textContent = s ? (s.kind === "sheet" ? `${s.t} thick` : `section ${s.t} × ${s.w}`) : "";
}
$("#w-cut [name=stock]").addEventListener("change", cutFields);
$("#w-cut").addEventListener("submit", e => {
  e.preventDefault();
  const f = e.currentTarget, s = D.stock.find(x => x.id === f.stock.value);
  const L = num(f.l.value, 1), W = s.kind === "sheet" ? num(f.w.value, 1) : s.w;
  if (!L || !W) { toast("Type a length" + (s.kind === "sheet" ? " and a width" : "") + " in mm."); return; }
  cutPiece(s.id, L, W, f.name.value.trim() || undefined);
  f.name.value = "";
});
$("#w-stock").addEventListener("click", e => {
  const b = e.target.closest("[data-del-stock]"); if (!b) return;
  D.stock = D.stock.filter(s => s.id !== b.dataset.delStock); renderWood(); commit();
});
$("#w-newstock").addEventListener("submit", e => {
  e.preventDefault();
  const f = e.currentTarget, kind = f.kind.value;
  const t = num(f.t.value, 1), w = num(f.w.value, 1), l = num(f.l.value, 1);
  if (!f.sname.value.trim() || !t || !w || !l) { toast("Fill in a name and all three sizes."); return; }
  D.stock.push({ id: uid(), name: f.sname.value.trim(), kind, t, w, l, color: f.color.value, note: "" });
  f.reset(); renderWood(); commit(); toast("Added to the wood list.");
});
$("#w-newstock [name=kind]").addEventListener("change", e => {
  const sheet = e.target.value === "sheet";
  $("#w-newstock .lw").textContent = sheet ? "Sheet width" : "Section width";
});

// ---------------- panel: lists ----------------
function renderLists() {
  const row = it => `<li data-sel="${it.id}" class="${it.id === selId ? "on" : ""} ${issues.has(it.id) ? "bad" : ""}"><b>${esc(it.name)}</b><small>${esc(fmtDims(it))}${it.kind === "piece" ? " · " + esc(stockOf(it)?.name || "?") : ""}</small></li>`;
  const pieces = D.items.filter(i => i.kind === "piece"), obst = D.items.filter(i => i.kind !== "piece");
  $("#w-pieces").innerHTML = pieces.length ? pieces.map(row).join("") : `<li class="empty">Nothing cut yet.</li>`;
  $("#w-obst").innerHTML = obst.length ? obst.map(row).join("") : `<li class="empty">No obstacles yet: add the things in the way, like a boiler, a pipe or a window sill.</li>`;
  $("#w-count").textContent = `${pieces.length} piece${pieces.length === 1 ? "" : "s"}`;
}
root.addEventListener("click", e => { const li = e.target.closest("[data-sel]"); if (li) { select(li.dataset.sel); view("sel"); } });

// ---------------- panel: piece (inspector) ----------------
function renderInspector(positionsOnly = false) {
  const it = selItem(), box = $("#w-insp");
  if (!it) { box.innerHTML = `<p class="hint">Click a piece in the view or in a list to change it. Cut a new one on the Wood tab.</p>`; return; }
  if (positionsOnly) { ["px", "py", "pz"].forEach((k, a) => { const el = box.querySelector(`[name=${k}]`); if (el && document.activeElement !== el) el.value = r1(it.pos[a]); }); renderGaps(it); renderIssues(it); return; }
  const s = it.kind === "piece" ? stockOf(it) : null;
  let size = "";
  if (it.kind === "piece") size = `<div class="row3"><label>Length<input name="L" inputmode="decimal" value="${r1(it.dims[0])}"></label>
      ${s && s.kind === "sheet" ? `<label>Width<input name="W" inputmode="decimal" value="${r1(it.dims[1])}"></label>` : `<label>Width<input value="${r1(it.dims[1])}" disabled></label>`}
      <label>Thickness<input value="${r1(it.dims[2])}" disabled></label></div>
      <label>Cut over-size, then scribe to fit <input name="cutDims" inputmode="decimal" placeholder="no: cut at the size above" value="${it.cutDims ? it.cutDims.map(r1).join(" × ") : ""}"></label>
      <label>Wood<select name="stock">${D.stock.map(x => `<option value="${x.id}" ${x.id === it.stock ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>`;
  else if (it.kind === "box") size = `<div class="row3">${["Along the wall", "Up", "Out"].map((t, a) => `<label>${t}<input name="s${a}" inputmode="decimal" value="${r1(it.size[a])}"></label>`).join("")}</div>`;
  else size = `<div class="row3"><label>Diameter<input name="dia" inputmode="decimal" value="${r1(it.dia)}"></label><label>Length<input name="len" inputmode="decimal" value="${r1(it.len)}"></label>
      <label>Runs<select name="axis"><option value="0">along the wall</option><option value="1">up</option><option value="2">out</option></select></label></div>`;
  box.innerHTML = `<form id="w-iform" autocomplete="off">
    <label>Name<input name="name" value="${esc(it.name)}"></label>
    <label>Note<input name="note" value="${esc(it.note || "")}" placeholder="what it is, e.g. Side · exterior-wall side"></label>
    ${size}
    <fieldset><legend>Position of its corner nearest the left wall, floor and back wall</legend><div class="row3">
      <label>From the left wall<input name="px" inputmode="decimal" value="${r1(it.pos[0])}"></label>
      <label>Off the floor<input name="py" inputmode="decimal" value="${r1(it.pos[1])}"></label>
      <label>From the back wall<input name="pz" inputmode="decimal" value="${r1(it.pos[2])}"></label></div>
      <p class="gaps"></p></fieldset>
    <div class="btns">
      <button type="button" data-turn="1" title="Quarter turn around the up axis (R)">⟲ Turn</button>
      <button type="button" data-turn="0" title="Tip it over towards you (T)">⤵ Tip</button>
      <button type="button" data-turn="2" title="Roll it on its side (Y)">↻ Roll</button>
      <button type="button" data-do="drop" title="Let it fall onto what's below (D)">↓ Drop</button>
      <button type="button" data-do="back" title="Push it against the back wall">⇡ To back wall</button>
      <button type="button" data-do="dup" title="Copy (Ctrl+D)">⧉ Copy</button>
      <button type="button" data-do="del" class="del" title="Delete (Del)">Delete</button>
    </div>
    <ul class="issues"></ul>
  </form>`;
  if (it.kind === "pipe") box.querySelector("[name=axis]").value = String(it.axis);
  if (it.kind === "piece") box.insertAdjacentHTML("beforeend", hwPanel(it));
  renderGaps(it); renderIssues(it);
}
function renderGaps(it) {
  const b = boundsOf(it), R = D.room, el = $("#w-insp .gaps");
  if (el) el.textContent = `To the right wall ${r1(R.w - b[0][1])} · to the ceiling ${r1(Math.min(...[b[0][0], b[0][1]].flatMap(x => [b[2][0], b[2][1]].map(z => hAt(x, z)))) - b[1][1])} · front edge ${r1(b[2][1])} from the back wall`;
}
function renderIssues(it) {
  const el = $("#w-insp .issues");
  if (el) el.innerHTML = (issues.get(it.id) || []).map(m => `<li>${esc(m)}</li>`).join("");
}
$("#w-insp").addEventListener("change", e => {
  const ru = e.target.closest("[data-rule]");
  if (ru && e.target.dataset.k) {
    const r = D.hardware.find(x => x.id === ru.dataset.rule), k = e.target.dataset.k, v = e.target.value;
    if (e.target.dataset.kind === "list") { const l = v.split(/[,; ]+/).map(Number).filter(x => isFinite(x) && x > 0); if (l.length) r[k] = l; }
    else if (e.target.dataset.kind === "list0") { const l = v.split(/[,; ]+/).filter(Boolean).map(Number).filter(x => isFinite(x) && x >= 0); if (l.length) r[k] = l; else delete r[k]; }
    else if (e.target.dataset.kind === "num") { const x = Number(v.replace(",", ".")); if (isFinite(x) && x >= 0) r[k] = x; }
    else r[k] = v;
    syncAll(); renderInspector(); root.querySelector(`#w-insp [data-rule="${r.id}"]`)?.setAttribute("open", ""); commit();
    return;
  }
  const it = selItem(); if (!it) return;
  if (e.target.dataset.tape) {
    const t = new Set(it.tape || []); e.target.checked ? t.add(e.target.dataset.tape) : t.delete(e.target.dataset.tape);
    if (t.size) it.tape = TAPE_EDGES.filter(x => t.has(x)); else delete it.tape;
    syncAll(); commit(); renderCuts(); return;
  }
  const n = e.target.name, v = e.target.value;
  if (n === "name") it.name = v.trim() || it.name;
  else if (n === "note") { if (v.trim()) it.note = v.trim(); else delete it.note; }
  else if (n === "L") { const x = num(v, 1); if (x) it.dims[0] = x; }
  else if (n === "W") { const x = num(v, 1); if (x) it.dims[1] = x; }
  else if (n === "cutDims") { const m = v.match(/^\s*(\d+(?:[.,]\d+)?)\s*[x×*]\s*(\d+(?:[.,]\d+)?)\s*$/i); if (!v.trim()) delete it.cutDims; else if (m) it.cutDims = [num(m[1], 1), num(m[2], 1)]; else toast("Type the cut size as length × width, e.g. 1240 × 80"); }
  else if (n === "stock") { const s = D.stock.find(x => x.id === v); it.stock = v; it.dims[2] = s.t; if (s.kind === "timber") it.dims[1] = s.w; }
  else if (/^s\d$/.test(n)) { const x = num(v, 1); if (x) it.size[+n[1]] = x; }
  else if (n === "dia" || n === "len") { const x = num(v, 1); if (x) it[n] = x; }
  else if (n === "axis") it.axis = +v;
  else if (["px", "py", "pz"].includes(n)) { const x = num(v, -100000); if (x !== null) it.pos["xyz".indexOf(n[1])] = x; }
  syncAll(); renderInspector(); renderLists(); commit();
});
$("#w-insp").addEventListener("click", e => {
  const b = e.target.closest("button"); if (!b) return;
  const it = selItem(); if (!it) return;
  if (b.dataset.hw) { try { const rs = newRules(b.dataset.hw, it); addRules(rs); toast(rs.length > 1 ? `Added ${rs.length} joints.` : "Added. Open it below to change the numbers."); } catch (err) { toast(err.message); } return; }
  if (b.dataset.hwdel) { D.hardware = D.hardware.filter(r => r.id !== b.dataset.hwdel); syncAll(); renderInspector(); commit(); return; }
  if (b.dataset.turn) turn(it, +b.dataset.turn);
  else act(b.dataset.do);
  syncAll(); renderInspector(); renderLists(); commit();
});
function act(what) {
  const it = selItem(); if (!it) return;
  if (what === "drop") it.pos[1] = dropY(it);
  else if (what === "back") it.pos[2] = 0;
  else if (what === "dup") {
    const c = JSON.parse(JSON.stringify(it)); c.id = uid(); c.name = nextName(it.name.replace(/ \d+$/, ""));
    const s = sizeOf(it); c.pos[0] = Math.min(D.room.w - s[0], it.pos[0] + s[0] + 20);
    if (c.pos[0] < it.pos[0] + s[0]) c.pos[1] = it.pos[1] + s[1];
    D.items.push(c); selId = c.id;
  } else if (what === "del") { D.items = D.items.filter(i => i.id !== it.id); selId = null; }
}

// ---------------- cut list: pieces packed onto sheets and planks ----------------
// Sheets: guillotine cuts (every cut goes right across, like the panel saw at the store), the saw kerf
// between pieces. Planks: longest first, each into the first plank it fits.
const cutCfg = () => (D.cut = Object.assign({ kerf: 4, trim: 0, rotate: true }, D.cut || {}));
const packSheets = (s, pcs) => packS(s, pcs, cutCfg());
const packBars = (s, pcs) => packB(s, pcs, cutCfg());
function cutPlan() {
  return D.stock.map(s => {
    const pcs = D.items.filter(i => i.kind === "piece" && i.stock === s.id);
    if (!pcs.length) return null;
    return Object.assign({ s, pcs }, s.kind === "sheet" ? packSheets(s, pcs) : packBars(s, pcs));
  }).filter(Boolean);
}
const sizeCell = (g, r) => (g.s.kind === "sheet" ? `${r1(r.dims[0])} × ${r1(r.dims[1])}` : r1(r.dims[0])) + (r.fit ? `<small>scribe to ${r1(r.fit[0])} × ${r1(r.fit[1])} on site</small>` : "");
const sizeTxt = (g, r) => (g.s.kind === "sheet" ? `${r1(r.dims[0])} × ${r1(r.dims[1])}` : r1(r.dims[0])) + (r.fit ? ` (scribe to ${r1(r.fit[0])} × ${r1(r.fit[1])} on site)` : "");
// the saw order for one sheet, as a numbered list
function sawHtml(s, sh) {
  const cuts = cutOrder(s, sh, cutCfg());
  if (!cuts.length) return "";
  const sz = a => `${r1(a[0])} × ${r1(a[1])}`;
  return `<ol class="saw">${cuts.map(c => c.trim ? `<li>${esc(c.text)}</li>` :
    `<li>${c.along === "lengthwise" ? "Lengthwise" : "Across"} cut on the ${sz(c.of)} at <b>${c.at}</b>: ${c.piece ? `<b>${esc(c.piece)}</b>` : sz(c.keep)} | ${c.restPiece ? `<b>${esc(c.restPiece)}</b>` : c.restOffcut ? `offcut ${sz(c.rest)}` : sz(c.rest)}</li>`).join("")}</ol>`;
}
// same-size pieces counted together, like on a store cut list
function groupSizes(pcs) {
  const m = new Map();
  pcs.forEach(it => {
    const c = cutSize(it), k = c.map(r1).join("×") + (it.cutDims ? "|" + it.dims.map(r1).join("×") : "");
    if (!m.has(k)) m.set(k, { dims: [c[0], c[1], it.dims[2]], fit: it.cutDims ? it.dims : null, names: [] });
    m.get(k).names.push(it.name);
  });
  return [...m.values()].sort((a, b) => b.dims[0] - a.dims[0] || b.dims[1] - a.dims[1]);
}

// one sheet or plank as an SVG drawing; big = labels sized for the full-page view
function sheetSvg(s, sh, n, big) {
  const L = s.l, W = s.w, f = big ? 34 : 60, pad = big ? 40 : 30;
  let b = `<rect x="0" y="0" width="${L}" height="${W}" class="cs-sheet"/>`;
  sh.free.forEach(fr => { if (fr.w > 1 && fr.h > 1) b += `<rect x="${fr.x}" y="${fr.y}" width="${fr.w}" height="${fr.h}" class="cs-off"/>`; });
  sh.parts.forEach(p => {
    const sel = p.it.id === selId ? " sel" : "", bad = issues.has(p.it.id) ? " bad" : "";
    b += `<g class="cs-part${sel}${bad}" data-sel="${p.it.id}"><rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}"/>`;
    const fs = Math.min(f * (big ? 2 : 1.6), p.h / 3.2, p.w / Math.max(6, p.it.name.length * 0.62));
    if (fs >= 18) b += `<text x="${p.x + p.w / 2}" y="${p.y + p.h / 2 - fs * 0.15}" font-size="${fs}" class="cs-n">${esc(p.it.name)}</text>`;
    const ds = Math.min(fs * 0.85, p.w / 7.5);
    if (ds >= 16) b += `<text x="${p.x + p.w / 2}" y="${p.y + p.h / 2 + fs * 0.95}" font-size="${ds}" class="cs-d">${r1(cutSize(p.it)[0])} × ${r1(cutSize(p.it)[1])}</text>`;
    b += `</g>`;
  });
  b += `<text x="0" y="${-pad * 0.45}" font-size="${f * 1.1}" class="cs-t">Sheet ${n} · ${L} × ${W} · ${Math.round(sh.used * 100)}% used</text>`;
  return `<svg class="cs" viewBox="${-pad} ${-pad * 1.9} ${L + 2 * pad} ${W + pad * 2.6}" role="img" aria-label="Sheet ${n}: ${sh.parts.map(p => esc(p.it.name)).join(", ")}">${b}</svg>`;
}
function barSvg(s, bar, n, big) {
  const L = s.l, H = big ? 150 : 220, f = big ? 46 : 70;
  let b = `<rect x="0" y="0" width="${L}" height="${H}" class="cs-sheet"/>`;
  if (bar.end < L) b += `<rect x="${bar.end}" y="0" width="${L - bar.end}" height="${H}" class="cs-off"/>`;
  bar.parts.forEach(p => {
    b += `<g class="cs-part${p.it.id === selId ? " sel" : ""}" data-sel="${p.it.id}"><rect x="${p.x}" y="0" width="${p.w}" height="${H}"/>`;
    const fs = Math.min(f, p.w / Math.max(5, (p.it.name.length + 6) * 0.6));
    if (fs >= 22) b += `<text x="${p.x + p.w / 2}" y="${H / 2 + fs * 0.35}" font-size="${fs}" class="cs-n">${esc(p.it.name)} · ${r1(p.w)}</text>`;
    b += `</g>`;
  });
  return `<svg class="cs bar" viewBox="-20 ${-f * 1.5} ${L + 40} ${H + f * 1.9}" role="img" aria-label="Length ${n}"><text x="0" y="${-f * 0.4}" font-size="${f}" class="cs-t">Length ${n} · ${L} · ${Math.round(bar.used * 100)}% used</text>${b}</svg>`;
}

function renderCuts() {
  const box = $("#w-cuts"); if (!box) return;
  const plan = cutPlan(), c = cutCfg();
  $("#w-cutcfg [name=kerf]").value = c.kerf; $("#w-cutcfg [name=trim]").value = c.trim; $("#w-cutcfg [name=rotate]").checked = c.rotate;
  if (!plan.length) { box.innerHTML = `<p class="hint">No pieces yet. Cut some on the Wood tab and they show up here.</p>`; $("#w-buy").innerHTML = ""; renderBig(plan); return; }
  let total = 0, priced = true;
  $("#w-buy").innerHTML = `<table class="buy"><thead><tr><th>Wood</th><th>Buy</th><th>Price each</th><th>Cost</th></tr></thead><tbody>${plan.map(g => {
    const n = g.sheets ? g.sheets.length : g.bars.length, unit = g.sheets ? (n === 1 ? "sheet" : "sheets") : (n === 1 ? "length" : "lengths");
    const cost = g.s.price ? g.s.price * n : null;
    if (cost === null) priced = false; else total += cost;
    return `<tr><td>${esc(g.s.name)}<small>${g.s.kind === "sheet" ? `${g.s.l} × ${g.s.w}` : `${g.s.l} long`}</small></td><td class="num"><b>${n}</b> ${unit}</td>
      <td><input data-price="${g.s.id}" inputmode="decimal" placeholder="€" value="${g.s.price ?? ""}" aria-label="Price of one ${esc(g.s.name)}"></td><td class="num">${cost === null ? "–" : "€" + cost.toFixed(2)}</td></tr>`;
  }).join("")}</tbody><tfoot><tr><td colspan="3">Total${priced ? "" : " (prices you filled in)"}</td><td class="num">€${total.toFixed(2)}</td></tr></tfoot></table>` + hardwareBuyHtml();
  box.innerHTML = plan.map(g => {
    const rows = groupSizes(g.pcs).map(r => `<tr><td class="num">${r.names.length}×</td><td class="num">${sizeCell(g, r)}</td><td>${esc(r.names.join(", "))}</td></tr>`).join("");
    const pics = g.sheets ? g.sheets.map((sh, i) => sheetSvg(g.s, sh, i + 1, false) + `<details class="sawd"><summary>Saw order, sheet ${i + 1}</summary>${sawHtml(g.s, sh)}</details>`).join("") : g.bars.map((b, i) => barSvg(g.s, b, i + 1, false)).join("");
    const big = g.tooBig.length ? `<ul class="issues"><li>Doesn't fit on one ${g.s.kind === "sheet" ? "sheet" : "length"}: ${esc(g.tooBig.map(i => `${i.name} (${cutSize(i).slice(0, g.s.kind === "sheet" ? 2 : 1).map(r1).join(" × ")})`).join(", "))}</li></ul>` : "";
    return `<section class="cg"><h3><i style="background:${esc(g.s.color)}"></i>${esc(g.s.name)}</h3><small>${g.s.kind === "sheet" ? `${g.s.t} thick` : `${g.s.t} × ${g.s.w}`} · ${g.pcs.length} piece${g.pcs.length === 1 ? "" : "s"}</small>
      <table class="cl"><thead><tr><th>Qty</th><th>${g.s.kind === "sheet" ? "Length × width" : "Length"}</th><th>Pieces</th></tr></thead><tbody>${rows}</tbody></table>${big}${pics}</section>`;
  }).join("") + (HW.holes.length ? `<section class="cg"><h2>Drilling</h2>${HW.problems.length ? `<ul class="issues">${HW.problems.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}${drillHtml(false)}</section>` : "");
  renderBig(plan);
}

// ---------------- drilling: one drawing and list per board with holes ----------------
function drillSvg(it, holes, big) {
  const L = it.dims[0], W = it.dims[1], a0 = it.axes[0], a1 = it.axes[1], b = boundsOf(it), A = "xyz";
  const f = Math.max(L, W) / (big ? 55 : 32), pad = f * 4.2;
  let g = `<rect x="0" y="0" width="${L}" height="${W}" class="ds-board"/>`;
  holes.forEach(h => {
    const s = surfaceOf(it, h), x = h.at[a0] - b[a0][0], y = W - (h.at[a1] - b[a1][0]);
    const tip = `<title>${esc(h.what)} · Ø${h.d} × ${r1(h.depth)} · ${esc(s.name)}</title>`;
    if (s.face) g += `<circle cx="${r1(x)}" cy="${r1(y)}" r="${Math.max(h.d / 2, Math.max(L, W) / 260)}" class="${s.key[0] === "+" ? "ds-f" : "ds-b"}">${tip}</circle>`;
    else {
      const dep = Math.min(h.depth, (s.axis === a0 ? L : W) / 3), w = Math.max(h.d, Math.max(L, W) / 260);
      const r = s.axis === a0 ? { x: s.key[0] === "+" ? L - dep : 0, y: y - w / 2, w: dep, h: w } : { x: x - w / 2, y: s.key[0] === "+" ? 0 : W - dep, w, h: dep };
      g += `<rect x="${r1(r.x)}" y="${r1(r.y)}" width="${r1(r.w)}" height="${r1(r.h)}" class="ds-e">${tip}</rect>`;
    }
  });
  const t = (x, y, txt, rot = 0) => `<text x="${r1(x)}" y="${r1(y)}" font-size="${r1(f)}" class="ds-t"${rot ? ` transform="rotate(${rot} ${r1(x)} ${r1(y)})"` : ""}>${esc(txt)}</text>`;
  g += t(L / 2, -f * 0.8, EDGE["+" + A[a1]]) + t(L / 2, W + f * 1.6, EDGE["-" + A[a1]]) + t(-f * 0.9, W / 2, EDGE["-" + A[a0]], -90) + t(L + f * 1.7, W / 2, EDGE["+" + A[a0]], -90);
  return `<svg class="ds" viewBox="${r1(-pad)} ${r1(-pad)} ${r1(L + 2 * pad)} ${r1(W + 2 * pad)}" role="img" aria-label="Drilling for ${esc(it.name)}">${g}</svg>`;
}
function drillHtml(big) {
  const pcs = D.items.filter(i => i.kind === "piece" && HW.holes.some(h => h.on === i.id));
  if (!pcs.length) return "";
  const A = "xyz";
  return pcs.map(it => {
    const hs = HW.holes.filter(h => h.on === it.id), rows = drillList(it, hs);
    return `<section class="drl"><h3 data-sel="${it.id}">${esc(it.name)} <small>${r1(it.dims[0])} × ${r1(it.dims[1])}${it.note ? ` · ${esc(it.note)}` : ""} · ${hs.length} hole${hs.length === 1 ? "" : "s"}</small></h3>
      ${drillSvg(it, hs, big)}<p class="hint">● on the ${FACE["+" + A[it.axes[2]]]} · ○ on the ${FACE["-" + A[it.axes[2]]]} · ▭ into an edge. Distances: from the left, from the bottom, from the front edge.</p>
      <table class="cl"><thead><tr><th>Holes</th><th>Where</th></tr></thead><tbody>${rows.map(r => `<tr><td class="num">${r.count}× Ø${r.d}<small>${r.depth} deep</small></td><td><b>${esc(r.surface)}</b> · ${esc(r.what)}<small>${r.where.map(esc).join("<br>")}</small></td></tr>`).join("")}</tbody></table></section>`;
  }).join("");
}
function hardwareBuyHtml() {
  const e = Object.entries(HW.parts);
  return e.length ? `<table class="buy hwb"><thead><tr><th>Hardware</th><th>Qty</th></tr></thead><tbody>${e.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="num"><b>${v}</b></td></tr>`).join("")}</tbody></table>` : "";
}
function renderBig(plan = cutPlan()) {
  const el = $("#w-big .sheets"); if (!el || $("#w-big").hidden) return;
  const c = cutCfg();
  el.innerHTML = `<header><h2>${esc(D.name)} · cut list</h2><p>All sizes in mm. Saw cut ${c.kerf} mm${c.trim ? `, ${c.trim} trimmed off each sheet edge` : ""}. ${c.rotate ? "Pieces may be turned on the sheet." : "Pieces keep their direction on the sheet."}</p></header>` +
    (plan.length ? plan.map(g => `<section><h3>${esc(g.s.name)} · ${g.s.kind === "sheet" ? `${g.s.t} thick` : `${g.s.t} × ${g.s.w}`} · buy ${g.sheets ? g.sheets.length : g.bars.length}</h3>
      <table class="cl"><thead><tr><th>Qty</th><th>Size</th><th>Pieces</th></tr></thead><tbody>${groupSizes(g.pcs).map(r => `<tr><td class="num">${r.names.length}×</td><td class="num">${sizeCell(g, r)}</td><td>${esc(r.names.join(", "))}</td></tr>`).join("")}</tbody></table>
      <div class="pics">${g.sheets ? g.sheets.map((sh, i) => `<div class="sawp">${sheetSvg(g.s, sh, i + 1, true)}${sawHtml(g.s, sh)}</div>`).join("") : g.bars.map((b, i) => barSvg(g.s, b, i + 1, true)).join("")}</div></section>`).join("")
      : `<p>No pieces yet.</p>`) +
    (HW.holes.length ? `<section><h2>Hardware to buy</h2>${hardwareBuyHtml()}</section><section><h2>Drilling</h2><div class="drls">${drillHtml(true)}</div></section>` : "");
}
$("#w-cutcfg").addEventListener("change", e => {
  const c = cutCfg(), n = e.target.name;
  if (n === "rotate") c.rotate = e.target.checked;
  else { const v = num(e.target.value, 0); if (v !== null) c[n] = v; }
  renderCuts(); commit();
});
$("#w-buy").addEventListener("change", e => {
  const id = e.target.dataset.price; if (!id) return;
  const s = D.stock.find(x => x.id === id), v = num(e.target.value, 0);
  if (s) { if (e.target.value.trim() === "") delete s.price; else if (v !== null) s.price = v; }
  renderCuts(); commit();
});
$("[data-act=big]").addEventListener("click", () => { $("#w-big").hidden = false; renderBig(); });
$("[data-act=close-big]").addEventListener("click", () => { $("#w-big").hidden = true; });
$("[data-act=print]").addEventListener("click", () => print());
// the cut list for the saw desk is its own page; save first so it reads this exact version
$("[data-act=saw-pdf]").addEventListener("click", () => {
  commit();
  const site = DESIGNS.some(d => d.id === D.id);
  open(`cutsheet.html?${site ? "d" : "w"}=${encodeURIComponent(D.id)}`, "_blank");
});
$("[data-act=copy-cuts]").addEventListener("click", async () => {
  const c = cutCfg();
  const txt = cutPlan().map(g => `${g.s.name} (${g.s.kind === "sheet" ? `${g.s.l} × ${g.s.w}, ${g.s.t} thick` : `${g.s.t} × ${g.s.w}, ${g.s.l} long`}): buy ${g.sheets ? g.sheets.length : g.bars.length}\n` +
    groupSizes(g.pcs).map(r => `  ${r.names.length}× ${sizeTxt(g, r)}  (${r.names.join(", ")})`).join("\n")).join("\n\n");
  try { await navigator.clipboard.writeText(`${D.name}: cut list, sizes in mm, saw cut ${c.kerf}\n\n${txt}\n`); toast("Cut list copied."); }
  catch (e) { toast("Couldn't copy: " + e.message); }
});
// clicking a piece on a sheet selects it in the room
root.addEventListener("click", e => { if (e.target.closest("#w-big") && e.target.closest("[data-sel]")) $("#w-big").hidden = true; });

// ---------------- build order: steps ----------------
// D.steps = [{ id, title, text, pieces: [piece ids] }]. While the Steps tab is open, the view shows the build
// up to the active step: earlier steps as normal, the active one in blue, later ones as faint ghosts.
const stepsOf = () => (D.steps = D.steps || []);
const stepOfPiece = id => stepsOf().findIndex(s => s.pieces.includes(id));
function addToStep(pieceId, k) {
  const S = stepsOf();
  if (!S.length) S.push({ id: uid(), title: "Step 1", text: "", pieces: [] });
  k = Math.min(Math.max(k, 0), S.length - 1);
  S.forEach(s => { s.pieces = s.pieces.filter(p => p !== pieceId); });
  S[k].pieces.push(pieceId);
  activeStep = k;
}
function renderSteps() {
  const box = $("#w-steps"); if (!box) return;
  const S = stepsOf(), byId = new Map(D.items.map(i => [i.id, i]));
  S.forEach(s => { s.pieces = s.pieces.filter(id => byId.has(id)); });
  if (activeStep >= S.length) activeStep = Math.max(0, S.length - 1);
  const chip = (id, k) => `<span class="chip" data-chip="${id}"><button type="button" data-pick="${id}" title="Show it">${esc(byId.get(id).name)}</button>${k != null ? `<button type="button" data-out="${id}" aria-label="Take ${esc(byId.get(id).name)} out of this step">×</button>` : ""}</span>`;
  box.innerHTML = S.length ? S.map((s, k) => `<li class="stp${k === activeStep ? " on" : ""}" data-step="${k}">
      <div class="sh"><span class="no">${k + 1}</span><input data-f="title" value="${esc(s.title)}" aria-label="Step ${k + 1} title">
        <button type="button" data-mv="-1" ${k ? "" : "disabled"} aria-label="Move up">↑</button><button type="button" data-mv="1" ${k < S.length - 1 ? "" : "disabled"} aria-label="Move down">↓</button><button type="button" data-delstep aria-label="Delete step ${k + 1}">×</button></div>
      <div class="chips">${s.pieces.map(id => chip(id, k)).join("") || `<small>No pieces: click pieces in the view to add them.</small>`}</div>
      <textarea data-f="text" rows="${k === activeStep ? 3 : 1}" placeholder="What to do, one line per instruction">${esc(s.text || "")}</textarea></li>`).join("")
    : `<li class="empty">No steps yet. Add one, or let it suggest an order.</li>`;
  const loose = D.items.filter(i => i.kind === "piece" && stepOfPiece(i.id) < 0);
  $("#w-loose").innerHTML = loose.length ? loose.map(i => chip(i.id)).join("") : `<small>Every piece is in a step.</small>`;
  $("#w-loose-n").textContent = loose.length;
  paintSelection();
}
$("#w-steps").addEventListener("click", e => {
  const li = e.target.closest("[data-step]"); if (!li) return;
  const k = +li.dataset.step, S = stepsOf(), b = e.target.closest("button");
  if (b?.dataset.mv) { const j = k + +b.dataset.mv; [S[k], S[j]] = [S[j], S[k]]; activeStep = j; commit(); }
  else if (b?.hasAttribute("data-delstep")) { S.splice(k, 1); activeStep = Math.max(0, k - 1); commit(); }
  else if (b?.dataset.out) { S[k].pieces = S[k].pieces.filter(p => p !== b.dataset.out); commit(); }
  else if (b?.dataset.pick) { activeStep = k; selId = b.dataset.pick; view("sel"); }
  else if (activeStep !== k) activeStep = k;
  else return;
  renderSteps();
});
$("#w-steps").addEventListener("change", e => {
  const li = e.target.closest("[data-step]"), f = e.target.dataset.f; if (!li || !f) return;
  stepsOf()[+li.dataset.step][f] = e.target.value; commit();
});
$("#w-steps").addEventListener("focusin", e => { const li = e.target.closest("[data-step]"); if (li && +li.dataset.step !== activeStep) { activeStep = +li.dataset.step; renderSteps(); li.closest("ol").querySelector(`[data-step="${activeStep}"] [data-f="${e.target.dataset.f}"]`)?.focus(); } });
$("#w-loose").addEventListener("click", e => { const b = e.target.closest("[data-pick]"); if (!b) return; addToStep(b.dataset.pick, activeStep); commit(); renderSteps(); });
$("[data-act=add-step]").addEventListener("click", () => { const S = stepsOf(); S.push({ id: uid(), title: `Step ${S.length + 1}`, text: "", pieces: [] }); activeStep = S.length - 1; commit(); renderSteps(); });
$("[data-act=suggest]").addEventListener("click", () => {
  // the loose pieces, bottom up: one step per height they start at (within 5 mm)
  const loose = D.items.filter(i => i.kind === "piece" && stepOfPiece(i.id) < 0).sort((a, b) => a.pos[1] - b.pos[1] || a.pos[0] - b.pos[0]);
  if (!loose.length) { toast("Every piece is already in a step."); return; }
  const S = stepsOf(); let last = null;
  loose.forEach(it => {
    if (!last || it.pos[1] - last.y > 5) { last = { y: it.pos[1], s: { id: uid(), title: `Step ${S.length + 1}`, text: "", pieces: [] } }; S.push(last.s); }
    last.s.pieces.push(it.id);
  });
  activeStep = 0; commit(); renderSteps(); toast("Suggested from the bottom up. Rename, reorder and move pieces as you like.");
});
$("[data-act=open-build]").addEventListener("click", () => {
  if (!D.items.some(i => i.kind === "piece")) { toast("Cut some pieces first."); return; }
  LS.put(D);
  window.open(`builder.html?w=${encodeURIComponent(D.id)}`, "_blank");
});

// ---------------- panel: file ----------------
function renderFile() {
  const all = LS.all(); all[D.id] = D;
  $("#w-dname").value = D.name;
  $("#w-designs").innerHTML = Object.values(all).sort((a, b) => b.updated - a.updated)
    .map(d => `<option value="${d.id}" ${d.id === D.id ? "selected" : ""}>${esc(d.name)}</option>`).join("");
  $("[data-act=save-folder]").hidden = !window.showSaveFilePicker;
}
$("#w-dname").addEventListener("change", e => { D.name = e.target.value.trim() || D.name; commit(); renderFile(); renderTitle(); });
$("#w-designs").addEventListener("change", e => { const d = LS.all()[e.target.value]; if (d) loadDesign(d); });
$("[data-act=new]").addEventListener("click", () => {
  const names = new Set(Object.values(LS.all()).map(d => d.name));
  let n = 1; while (names.has(`New room ${n}`)) n++;
  loadDesign(newDesign(`New room ${n}`));
  setTab("file"); const f = $("#w-dname"); f.focus(); f.select();
  toast("New design: type its name, then set up the room on the Room tab.");
});
$("[data-act=copy-design]").addEventListener("click", () => { const c = JSON.parse(JSON.stringify(D)); c.id = uid(); c.name = D.name + " (copy)"; loadDesign(c); });
$("[data-act=del-design]").addEventListener("click", () => {
  // no pop-ups (some browsers block them): the first click arms the button, the second deletes
  const b = $("[data-act=del-design]");
  if (!b.dataset.armed) {
    b.dataset.armed = "1"; b.textContent = "Click again to delete";
    toast(`This deletes "${D.name}" from this browser. Export it first if you want to keep it.`);
    setTimeout(() => { delete b.dataset.armed; b.textContent = "Delete"; }, 4000);
    return;
  }
  delete b.dataset.armed; b.textContent = "Delete";
  LS.drop(D.id);
  const rest = Object.values(LS.all()).sort((a, b) => b.updated - a.updated);
  loadDesign(rest[0] || newDesign("My first room"));
});
const slug = s => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "design";
$("[data-act=export]").addEventListener("click", () => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(D, null, 1)], { type: "application/json" }));
  a.download = `${slug(D.name)}.workshop.json`;
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
let fileHandle = null;
$("[data-act=save-folder]").addEventListener("click", async () => {
  try {
    if (!fileHandle) fileHandle = await window.showSaveFilePicker({ suggestedName: `${slug(D.name)}.workshop.json`, types: [{ description: "Workshop design", accept: { "application/json": [".json"] } }] });
    const w = await fileHandle.createWritable(); await w.write(JSON.stringify(D, null, 1)); await w.close();
    toast(`Saved to ${fileHandle.name}`);
  } catch (e) { if (e.name !== "AbortError") toast("Couldn't save the file: " + e.message); }
});
$("[data-act=import]").addEventListener("click", () => $("#w-file").click());
$("#w-file").addEventListener("change", async e => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.format !== "workshop/1" || !d.room || !Array.isArray(d.items)) throw new Error("not a workshop design");
    if (LS.all()[d.id]) { d.id = uid(); d.name += " (from file)"; }      // never overwrite what's in the browser
    loadDesign(d); toast(`Opened ${f.name}`);
  } catch (err) { toast("Couldn't open that file: " + err.message); }
  e.target.value = "";
});


// ---------------- designs kept on the site (designs/<id>.workshop.json) ----------------
// workshop.html?d=<id> opens one. Whichever is newer wins: the file (say, after Claude edited it) or the copy
// in this browser (after you changed it here). "Load the site version" always takes the file.
function checkDesign(d) {
  if (!d || d.format !== "workshop/1" || !d.room || !Array.isArray(d.items)) throw new Error("not a workshop design (format workshop/1)");
  d.stock = d.stock || []; d.steps = d.steps || []; d.hardware = d.hardware || [];
  d.items.forEach(it => { if (!it.id) it.id = uid(); });
  return d;
}
async function fetchSiteDesign(id) {
  const r = await fetch(`designs/${encodeURIComponent(id)}.workshop.json`, { cache: "no-store" });
  if (!r.ok) throw new Error(`designs/${id}.workshop.json: ${r.status}`);
  const d = checkDesign(await r.json());
  d.id = id; d.source = `designs/${id}.workshop.json`;
  return d;
}
async function openSiteDesign(id, force = false) {
  try {
    const f = await fetchSiteDesign(id), mine = LS.all()[id];
    if (mine && !force && (mine.updated || 0) >= (f.updated || 0)) {
      if (D.id !== id) loadDesign(mine);
      if (JSON.stringify({ ...mine, updated: 0 }) !== JSON.stringify({ ...f, updated: 0, source: mine.source })) toast(`Opened your copy of "${mine.name}" from this browser: it's newer than the site file. File tab → "Load the site version" to swap.`);
      return;
    }
    loadDesign(f);
    toast(mine ? `Loaded the site version of "${f.name}".` : `Opened "${f.name}" from the site.`);
  } catch (e) { toast("Couldn't open the site design: " + e.message); }
}
function renderSite() {
  $("#w-site").innerHTML = DESIGNS.map(d => `<li><button type="button" class="linkish" data-site="${esc(d.id)}">${esc(d.name)}</button><small>${esc(d.place || "")}</small></li>`).join("");
  $("[data-act=site-reload]").hidden = !D.source;
}
$("#w-site").addEventListener("click", e => { const b = e.target.closest("[data-site]"); if (b) { history.replaceState(null, "", `?d=${b.dataset.site}`); openSiteDesign(b.dataset.site); } });
$("[data-act=site-reload]").addEventListener("click", () => { if (D.source) openSiteDesign(D.id, true); });

// ---------------- the design as text: to hand to Claude (or any AI) and paste back ----------------
$("[data-act=text-show]").addEventListener("click", () => { $("#w-text").value = JSON.stringify(D, null, 1); $("#w-textbox").hidden = false; });
$("[data-act=text-copy]").addEventListener("click", async () => {
  const txt = `${describe()}\n\nThe design as JSON (format workshop/1, sizes in mm; see workshop/API.md in the bijkeuken-voorzetwand repo):\n${JSON.stringify(D)}`;
  try { await navigator.clipboard.writeText(txt); toast("Copied: a summary plus the design. Paste it into a chat with Claude."); }
  catch (e) { $("#w-text").value = txt; $("#w-textbox").hidden = false; toast("Couldn't reach the clipboard: select the text below and copy it."); }
});
$("[data-act=text-apply]").addEventListener("click", () => {
  try {
    let t = $("#w-text").value.trim();
    const i = t.indexOf("{"); if (i > 0) t = t.slice(i);                 // allow a summary or a ```json fence before it
    t = t.replace(/```\s*$/, "");
    const d = checkDesign(JSON.parse(t));
    d.id = D.id; d.source = D.source; if (!d.source) delete d.source;
    D = d; syncAll(); commit(); buildRoom(); syncAll(); renderAll();
    toast("Applied. Ctrl+Z takes it back.");
  } catch (e) { toast("Couldn't use that text: " + e.message); }
});
$("[data-act=text-close]").addEventListener("click", () => { $("#w-textbox").hidden = true; });

// ---------------- a plain-text summary ----------------
function describe() {
  const R = D.room, pcs = D.items.filter(i => i.kind === "piece"), other = D.items.filter(i => i.kind !== "piece");
  const walls = Object.entries(R.walls).filter(([, v]) => v).map(([k]) => k).join(", ") || "none";
  const L = [`Design: ${D.name}`, `Room: ${R.w} along the back wall × ${R.d} deep, ceiling ${R.slope === "none" ? R.h : `${R.h} → ${R.h1} (sloping along ${R.slope})`}. Walls: ${walls}.`,
    "Coordinates in mm: x from the left wall along the back wall, y up from the floor, z out from the back wall. pos = the corner nearest the left wall, floor and back wall; size = [x, y, z].", "", `Pieces (${pcs.length}):`];
  pcs.forEach(it => L.push(`- ${it.name}${it.note ? ` (${it.note})` : ""}: ${it.dims.map(r1).join(" × ")}${it.cutDims ? ` (cut at ${it.cutDims.map(r1).join(" × ")}, scribed to fit)` : ""} ${stockOf(it)?.name || it.stock}, size [${sizeOf(it).map(r1)}] at [${it.pos.map(r1)}]`));
  if ((R.features || []).length) { L.push("", "In the walls:"); R.features.forEach(f => L.push(`- ${f.id} ${f.name || KINDS[f.kind]}: ${f.kind} in the ${f.wall} wall, along ${f.a.join("–")}, height ${f.y.join("–")}, ${f.kind === "buildout" ? "sticks out" : "goes in"} ${f.depth || 0}${f.sill ? `, sill sticks out ${f.sill.out || 0}, ${f.sill.t ?? 20} thick` : ""}${f.guess ? " (GUESS)" : ""}${f.note ? ` · ${f.note}` : ""}`)); }
  if (other.length) { L.push("", "In the room:"); other.forEach(it => L.push(`- ${it.name}: ${it.kind} ${fmtDims(it)}, size [${sizeOf(it).map(r1)}] at [${it.pos.map(r1)}]`)); }
  const S = D.steps || [];
  if (S.length) { L.push("", "Steps:"); S.forEach((s, k) => L.push(`${k + 1}. ${s.title}${s.pieces.length ? ": " + s.pieces.map(id => D.items.find(i => i.id === id)?.name).filter(Boolean).join(", ") : ""}`)); }
  if ((D.hardware || []).length) {
    L.push("", "Hardware (rules; holes are worked out from them):");
    D.hardware.forEach(r => L.push(`- ${r.id}: ${ruleTitle(r)} ${JSON.stringify(r)}`));
    const parts = Object.entries(HW.parts); if (parts.length) L.push("Hardware to buy: " + parts.map(([k, v]) => `${v}× ${k}`).join(", "));
    L.push(`Holes: ${HW.holes.length} in ${new Set(HW.holes.map(h => h.on)).size} boards. workshop.drilling(name) lists them per board.`);
  }
  checkIssues();
  if (HW.problems.length) { L.push("", "Hardware problems:"); HW.problems.forEach(p => L.push("- " + p)); }
  if (issues.size) { L.push("", "Problems:"); issues.forEach((m, id) => L.push(`- ${D.items.find(i => i.id === id)?.name}: ${m.join("; ")}`)); }
  const plan = cutPlan();
  if (plan.length) { L.push("", "To buy:"); plan.forEach(g => L.push(`- ${g.s.name}: ${g.s.kind === "sheet" ? g.sheets.length + " sheet(s)" : g.bars.length + " length(s)"}${g.tooBig?.length ? `, too big to cut: ${g.tooBig.map(p => p.name).join(", ")}` : ""}`)); }
  return L.join("\n");
}

// ---------------- toolbar, keys, toast ----------------
function setToggle(k, v) {
  ui[k] = v;
  const b = root.querySelector(`[data-t="${k}"]`); if (b) b.setAttribute("aria-pressed", String(v));
  if (k === "ceiling" && ceilMesh) ceilMesh.visible = v;
  if (k === "person") person.visible = v;
  if (k === "hardware") hwGroup.visible = v;
  if (k === "measure") { root.classList.toggle("measuring", v); clearMeasure(); }
}
root.querySelectorAll("[data-t]").forEach(b => b.addEventListener("click", () => setToggle(b.dataset.t, !ui[b.dataset.t])));
root.querySelectorAll("[data-view]").forEach(b => b.addEventListener("click", () => view(b.dataset.view)));
$("#w-grid").addEventListener("change", e => { ui.grid = +e.target.value; });
$("[data-act=undo]").addEventListener("click", undo);
$("[data-act=redo]").addEventListener("click", redo);
let toastT;
function toast(msg) { const t = $("#w-toast"); t.textContent = msg; t.hidden = false; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3500); }
addEventListener("keydown", e => {
  if (e.target.closest("input, select, textarea")) { if (e.key === "Enter" && e.target.matches("input")) e.target.blur(); return; }
  const mod = e.metaKey || e.ctrlKey, k = e.key;
  if (mod && (k === "z" || k === "Z")) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && k === "y") { e.preventDefault(); redo(); return; }
  if (k === "m" || k === "M") { setToggle("measure", !ui.measure); return; }
  if (k === "Escape") { if (ui.measure) clearMeasure(); else select(null); return; }
  const it = selItem(); if (!it) return;
  const step = e.shiftKey ? 100 : e.altKey ? 1 : 10;
  const nudge = { ArrowLeft: [0, -step], ArrowRight: [0, step], ArrowUp: [2, -step], ArrowDown: [2, step], PageUp: [1, step], PageDown: [1, -step] }[k];
  if (nudge) { e.preventDefault(); it.pos[nudge[0]] = Math.max(nudge[0] === 1 ? 0 : -1e6, it.pos[nudge[0]] + nudge[1]); }
  else if (mod && (k === "d" || k === "D")) { e.preventDefault(); act("dup"); }
  else if (k === "Delete" || k === "Backspace") { e.preventDefault(); act("del"); }
  else if (k === "r" || k === "R") turn(it, 1);
  else if (k === "t" || k === "T") turn(it, 0);
  else if (k === "y" || k === "Y") turn(it, 2);
  else if (k === "d" || k === "D") act("drop");
  else if (k === "f" || k === "F") { view("sel"); return; }
  else return;
  syncAll(); renderInspector(); renderLists(); commit();
});

// ---------------- loop ----------------
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
function tick(now) {
  if (camTw) {
    const t = Math.min(1, (now - camTw.start) / camTw.dur), e = ease(t);
    camera.position.lerpVectors(camTw.p0, camTw.p1, e);
    controls.target.lerpVectors(camTw.t0, camTw.t1, e);
    if (t >= 1) camTw = null;
  }
  controls.update();
  renderer.render(scene, camera);
  placeLabels();
  requestAnimationFrame(tick);
}
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
}
new ResizeObserver(resize).observe(stage);
resize();

function renderTitle() { $("#w-title").textContent = D.name; document.title = `Workshop · ${D.name}`; }
function renderAll() { renderTitle(); renderRoom(); renderWood(); renderLists(); renderInspector(); renderFile(); renderCuts(); renderSteps(); renderSite(); }
buildRoom(); syncAll(); renderAll(); setTab("room");
// the sun/moon switch in the menu (or the computer) changed light/dark: recolour the 3D view in place
onTheme(d => {
  if (d === dark) return;
  const from = Object.assign({}, COL);
  dark = d; Object.assign(COL, d ? PAL.dark : PAL.light);
  recolour(scene, from, COL, [edgeMat, inkLine, fixLine]);
  hemi.intensity = d ? 1.4 : 1.6; sun.intensity = d ? 1.2 : 1.6;
  buildRoom(); syncAll();
});
Object.keys(ui).forEach(k => { if (typeof ui[k] === "boolean") setToggle(k, ui[k]); });
{ // first view, no animation
  view("3d"); camera.position.copy(camTw.p1); controls.target.copy(camTw.t1); camTw = null;
}
LS.put(D);
root.classList.add("w-ready");
const siteId = new URLSearchParams(location.search).get("d");
if (siteId) openSiteDesign(siteId);
requestAnimationFrame(tick);
// ---------------- control from the console or by an AI (documented in workshop/API.md) ----------------
const clone = o => JSON.parse(JSON.stringify(o));
function findItem(ref) {
  const it = D.items.find(i => i.id === ref) || D.items.find(i => i.name === ref);
  if (!it) throw new Error(`no item "${ref}"`);
  return it;
}
// a piece from a size in room axes: { stock, size: [x, y, z], pos } → dims [L, W, T] + axes
function pieceFromSize(o) {
  const s = D.stock.find(x => x.id === o.stock); if (!s) throw new Error(`no stock "${o.stock}"`);
  const size = o.size, tAx = [0, 1, 2].filter(a => Math.abs(size[a] - s.t) < 0.5).sort((a, c) => size[a] - size[c])[0];
  if (tAx === undefined) throw new Error(`no side of [${size}] is ${s.t} thick (${s.name})`);
  const rest = [0, 1, 2].filter(a => a !== tAx);
  let [lAx, wAx] = rest.sort((a, c) => size[c] - size[a]);
  if (s.kind === "timber") { const w = rest.find(a => Math.abs(size[a] - s.w) < 0.5); if (w === undefined) throw new Error(`timber ${s.name} is ${s.w} wide: [${size}] has no side that wide`); wAx = w; lAx = rest.find(a => a !== w); }
  return { dims: [size[lAx], size[wAx], size[tAx]], axes: [lAx, wAx, tAx] };
}
function makeItem(o) {
  const it = { id: o.id || uid(), kind: o.kind || "piece", name: o.name || nextName(o.kind === "box" ? "Obstacle" : o.kind === "pipe" ? "Pipe" : "Piece") };
  if (D.items.some(i => i.id === it.id)) throw new Error(`id "${it.id}" is taken`);
  if (it.kind === "piece") {
    it.stock = o.stock;
    if (o.note) it.note = o.note;
    if (o.size) Object.assign(it, pieceFromSize(o));
    else {
      const s = D.stock.find(x => x.id === o.stock); if (!s) throw new Error(`no stock "${o.stock}"`);
      it.dims = [o.dims[0], s.kind === "timber" ? s.w : o.dims[1], s.t]; it.axes = o.axes || [0, 2, 1];
    }
  } else if (it.kind === "box") it.size = o.size.slice();
  else if (it.kind === "pipe") Object.assign(it, { axis: o.axis ?? 1, dia: o.dia ?? 22, len: o.len ?? 1000 });
  else throw new Error(`kind must be piece, box or pipe`);
  it.pos = (o.pos || [0, 0, 0]).slice();
  return it;
}
function changed() { buildRoom(); syncAll(); if (selId && !D.items.some(i => i.id === selId)) selId = null; renderAll(); commit(); paintSelection(); return api.describe(); }
const api = {
  get D() { return D; },
  get: () => clone(D),
  describe,
  issues: () => { checkIssues(); return [...issues].map(([id, m]) => ({ name: D.items.find(i => i.id === id)?.name, problems: m })).concat(HW.problems.length ? [{ name: "hardware", problems: HW.problems }] : []); },
  // hardware: rules name pieces by name or id; the holes are worked out from where the pieces are
  hardware: () => ({ rules: clone(D.hardware || []), parts: { ...HW.parts }, holes: HW.holes.length, problems: HW.problems.slice() }),
  drilling: ref => { const it = findItem(ref); return drillList(it, HW.holes.filter(h => h.on === it.id)).map(r => `${r.count}× Ø${r.d} × ${r.depth} in the ${r.surface} (${r.what}): ${r.where.join(" | ")}`); },
  addHardware(...rules) {
    D.hardware = D.hardware || [];
    rules.flat().forEach(r0 => {
      const r = clone(r0); r.id = r.id || uid();
      ["a", "b", "door", "side", "piece"].forEach(k => { if (r[k] != null && !/^(wall:|floor)/.test(r[k])) r[k] = findItem(r[k]).id; });
      if (r.pieces) r.pieces = r.pieces.map(x => findItem(x).id);
      D.hardware.push(r);
    });
    return changed();
  },
  autoHardware: (type, ref) => { addRules(newRules(type, findItem(ref))); return describe(); },
  updateHardware(id, patch) { const r = (D.hardware || []).find(x => x.id === id); if (!r) throw new Error(`no hardware "${id}"`); Object.assign(r, clone(patch)); ["a", "b", "door", "side", "piece"].forEach(k => { if (patch[k] != null && !/^(wall:|floor)/.test(patch[k])) r[k] = findItem(patch[k]).id; }); if (patch.pieces) r.pieces = patch.pieces.map(x => findItem(x).id); return changed(); },
  removeHardware(...ids) { ids = ids.flat(); D.hardware = (D.hardware || []).filter(r => !ids.includes(r.id)); return changed(); },
  cutList: () => cutPlan().map(g => ({ stock: g.s.id, name: g.s.name, buy: g.s.kind === "sheet" ? g.sheets.length : g.bars.length, unit: g.s.kind === "sheet" ? "sheet" : "length",
    pieces: groupSizes(g.pcs).map(x => Object.assign({ qty: x.names.length, size: x.dims.slice(0, g.s.kind === "sheet" ? 2 : 1), names: x.names }, x.fit ? { scribeTo: x.fit.slice(0, 2) } : {})), tooBig: (g.tooBig || []).map(p => p.name),
    layout: g.sheets ? g.sheets.map(sh => ({ pieces: sh.parts.map(p => ({ name: p.it.name, at: [p.x, p.y], size: [p.w, p.h], turned: p.rot })), saw: cutOrder(g.s, sh, cutCfg()).map(c => c.trim ? c.text : `${c.along} cut on the ${c.of.join(" × ")} at ${c.at}: ${c.piece || c.keep.join(" × ")} | ${c.restPiece || (c.restOffcut ? "offcut " : "") + c.rest.join(" × ")}`) }))
      : g.bars.map(b => ({ pieces: b.parts.map(p => ({ name: p.it.name, at: p.x, length: p.w })) })) })),
  list: () => D.items.map(i => ({ id: i.id, name: i.name, kind: i.kind, note: i.note, stock: i.stock, dims: i.dims, size: sizeOf(i), pos: i.pos })),
  find: ref => clone(findItem(ref)),
  // changes: each is one undo step, and returns the new summary
  set(d) { d = checkDesign(clone(d)); d.id = d.id || D.id; D = d; return changed(); },
  add(...objs) { objs.flat().forEach(o => D.items.push(makeItem(o))); return changed(); },
  update(ref, patch) {
    const it = findItem(ref);
    if (patch.size && it.kind === "piece") Object.assign(it, pieceFromSize({ stock: patch.stock || it.stock, size: patch.size }));
    Object.entries(patch).forEach(([k, v]) => { if (k !== "size" || it.kind !== "piece") it[k] = clone(v); });
    if (patch.stock && !patch.size && it.kind === "piece") it.dims[2] = D.stock.find(x => x.id === patch.stock).t;
    return changed();
  },
  move(ref, pos) { findItem(ref).pos = pos.slice(); return changed(); },
  remove(...refs) { const ids = refs.flat().map(r => findItem(r).id); D.items = D.items.filter(i => !ids.includes(i.id)); (D.steps || []).forEach(s => { s.pieces = s.pieces.filter(p => !ids.includes(p)); }); return changed(); },
  addFeature(f) { const fe = Object.assign({ id: uid() }, clone(f)); D.room.features = [...(D.room.features || []), fe]; return changed(); },
  updateFeature(id, patch) { const fe = (D.room.features || []).find(x => x.id === id || x.name === id); if (!fe) throw new Error(`no wall feature "${id}"`); Object.assign(fe, clone(patch)); return changed(); },
  removeFeature(id) { D.room.features = (D.room.features || []).filter(x => x.id !== id && x.name !== id); return changed(); },
  room(patch) { Object.assign(D.room, clone(patch)); if (patch.walls) D.room.walls = Object.assign({ back: true, left: true, right: true, front: false }, patch.walls); return changed(); },
  addStock(...list) { list.flat().forEach(s => { const i = D.stock.findIndex(x => x.id === s.id); if (i >= 0) D.stock[i] = { ...D.stock[i], ...s }; else D.stock.push({ color: "#e8dcc4", ...s }); }); return changed(); },
  // steps: [{ title, text, pieces: [names or ids] }]
  setSteps(list) { D.steps = list.map(s => ({ id: s.id || uid(), title: s.title, text: s.text || "", pieces: (s.pieces || []).map(r => findItem(r).id) })); return changed(); },
  undo, redo,
  // looking
  select: ref => { select(ref == null ? null : findItem(ref).id); },
  view: kind => view(kind),                  // "3d", "front", "top", "side" or "sel"
  tab: t => setTab(t),                       // "room", "wood", "piece", "cuts", "steps", "file"
  step: k => { activeStep = k; setTab("steps"); renderSteps(); },
  openSite: (id, force) => openSiteDesign(id, force),
  // older names, kept working
  cutPiece, syncAll, commit
};
window.workshop = api;


const nav = document.querySelector(".site-nav");
const setNav = () => document.documentElement.style.setProperty("--nav-h", (nav ? nav.offsetHeight : 0) + "px");
setNav(); addEventListener("resize", setNav);
