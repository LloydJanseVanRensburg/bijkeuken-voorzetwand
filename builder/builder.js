// 3D build tool: plays a project's build steps at real size (1 unit = 1 mm).
// Plays Workshop designs: the ones kept on the site (designs/, ?d=<id>) and the ones in this browser
// (?w=<id>), turned into steps by workshop/to-project.js. three.js from vendor/, nothing else.
import * as THREE from "three";
import { OrbitControls } from "three/addons/OrbitControls.js";
import { DESIGNS } from "../designs/index.js";
import { toProject } from "../workshop/to-project.js";
import { openDesign, browserDesigns } from "../workshop/store.js";
import { isDark, recolour, onTheme } from "../workshop/theme3d.js";
import { bake, tipOf, srcOf } from "../workshop/merge.js";

const root = document.getElementById("builder");
const stage = root.querySelector(".b-stage");
const labelLayer = root.querySelector(".b-labels");
const $ = s => root.querySelector(s);

// ---------------- load the project ----------------
const params = new URLSearchParams(location.search);
// Workshop designs: ?d=<id> a site design (your newer copy from the Workshop wins), ?w=<id> one only in this browser
const wsDesigns = browserDesigns();
const wsId = params.get("w");
let entry, P, yours = false;
try {
  // ?p= is the old address of the same thing
  const want = params.get("d") || params.get("p");
  entry = wsId ? { id: wsId } : DESIGNS.find(d => d.id === want) || (want?.startsWith("private/") ? { id: want, name: want } : DESIGNS[0]);
  const got = await openDesign(wsId ? { w: wsId } : { d: entry.id });
  P = toProject(got.D);
  yours = got.yours && !wsId;
} catch (e) {
  root.classList.add("b-fail");
  $(".b-fail-msg").textContent = `Couldn't load the project: ${e.message}`;
  throw e;
}
document.title = `3D build · ${P.title}`;
$("#b-title").textContent = P.title;
$("#b-place").textContent = (P.place || "") + (yours ? " · your copy from the Workshop" : "");
const sel = $("#b-proj");
const site = new Set(DESIGNS.map(d => d.id));
const g1 = document.createElement("optgroup"); g1.label = "Projects";
DESIGNS.forEach(d => g1.appendChild(new Option(d.name, "d:" + d.id, false, !wsId && d.id === entry.id)));
if (!wsId && !site.has(entry.id)) g1.appendChild(new Option(P.title || entry.id, "d:" + entry.id, false, true));   // a private design (this computer only)
sel.appendChild(g1);
const wsList = Object.values(wsDesigns).filter(d => !site.has(d.id) && (d.items || []).length).sort((a, b) => b.updated - a.updated);
if (wsList.length) {
  const g = document.createElement("optgroup"); g.label = "Your designs (this browser)";
  wsList.forEach(d => g.appendChild(new Option(d.name, "w:" + d.id, false, d.id === wsId)));
  sel.appendChild(g);
}
sel.addEventListener("change", () => { const [k, id] = [sel.value.slice(0, 1), sel.value.slice(2)]; location.href = `?${k}=${encodeURIComponent(id)}`; });
$("#b-links").insertAdjacentHTML("beforeend", `<a href="workshop.html?${wsId ? "w" : "d"}=${encodeURIComponent(entry.id)}">Edit in the Workshop</a>`);
const links = $("#b-links");
if (P.guide) links.insertAdjacentHTML("beforeend", `<a href="${P.guide}">Written guide</a>`);
if (P.plan) links.insertAdjacentHTML("beforeend", `<a href="${P.plan}">Plan & cut list</a>`);

const N = P.steps.length;
const DEG = Math.PI / 180;
const V3 = (a = 0, b = 0, c = 0) => new THREE.Vector3(a, b, c);
const DIR = s => { const v = V3(); v[s[1]] = s[0] === "-" ? -1 : 1; return v; };
const AXI = { x: 0, y: 1, z: 2 };
const boxSize = b => V3(b[1] - b[0], b[3] - b[2], b[5] - b[4]);
const boxMid = b => V3((b[0] + b[1]) / 2, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2);
const fmt = v => String(Math.round(v * 10) / 10);          // 2613, 22.5: written like the plans, no thousands gap

// ---------------- renderer, camera, light ----------------
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: devicePixelRatio < 1.5, alpha: true, powerPreference: "high-performance" });      // (a sharp screen smooths edges by itself)
} catch (e) {
  root.classList.add("b-fail");
  throw e;
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false;
// Draw only when something changes or moves (a step playing, the view turning, the mouse or keys in use); shadows
// only when the model changes. redraw(true) asks for both.
let needDraw = 2, shadowsDirty = true, lastDraw = 0;
const redraw = (shadows = false) => { needDraw = 2; if (shadows) shadowsDirty = true; };
["pointerdown", "pointermove", "pointerup", "wheel", "keydown", "keyup", "input", "change", "click"].forEach(t => addEventListener(t, () => redraw(), { capture: true, passive: true }));
stage.appendChild(renderer.domElement);

// colours for light and dark (theme.js and the switch in the menu say which); COL is the one in use
const PAL = {
  dark: { hemiG: 0x40382f, gridA: 0x5a554d, gridB: 0x4a463f, board: 0xd8d7d2, boardNew: 0x6f95f0, edge: 0x2a3038, tape: 0x5b8cff, steel: 0xaab3bd, dark: 0x30353c, timber: 0xc49a5c, fix: 0xff6a3d, white: 0xffffff,
      hole: 0x111418, pencil: 0x4a4f57, osb: 0x8d8a83, brick: 0x8a6a5e, plaster: 0x6f6c66, wood: 0x8a7a62, roof: 0x4a4442, glass: 0x9cc6e8, context: 0x7c8590, floor: 0x3c3934, ceiling: 0x7f9cc4, person: 0x8fa3bd, ink: 0xe6ebf1, ghost: 0x7da6ff },
  light: { hemiG: 0x9a8f80, gridA: 0xa69c8d, gridB: 0xb9b0a2, board: 0xf5f4f0, boardNew: 0x8fb0ff, edge: 0x4c5664, tape: 0x1f56c9, steel: 0x98a2ad, dark: 0x3a4049, timber: 0xd8b47a, fix: 0xe0552a, white: 0xffffff,
      hole: 0x15181c, pencil: 0x5a5f66, osb: 0xefebe3, brick: 0xcaa596, plaster: 0xf0ece4, wood: 0xd9c7a6, roof: 0x6d635e, glass: 0xa9d2f2, context: 0xdfe4ea, floor: 0xcdc4b6, ceiling: 0xa9c1e2, person: 0x9fb3cc, ink: 0x1b2430, ghost: 0x1f56c9 }
};
let dark = isDark();
const COL = Object.assign({}, dark ? PAL.dark : PAL.light);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 20, 80000);
camera.position.set(5000, 4000, 7000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.minDistance = 150;
controls.maxDistance = 25000;
controls.maxPolarAngle = Math.PI * 0.62;
controls.screenSpacePanning = true;

const hemi = new THREE.HemisphereLight(0xffffff, COL.hemiG, dark ? 1.4 : 1.6);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff6ea, dark ? 1.3 : 1.7);
sun.position.set(4200, 7000, 6500);
sun.target.position.set(2200, 0, 2000);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -6500, right: 6500, top: 6500, bottom: -6500, near: 500, far: 25000 });
sun.shadow.bias = -0.0005;
sun.shadow.normalBias = 4;
scene.add(sun, sun.target);

const std = (c, o = {}) => new THREE.MeshStandardMaterial(Object.assign({ color: c, roughness: 0.85, metalness: 0 }, o));
const M = {
  steel: std(COL.steel, { roughness: 0.45, metalness: 0.35 }), dark: std(COL.dark, { roughness: 0.6 }), timber: std(COL.timber),
  fix: std(COL.fix, { roughness: 0.5 }), white: std(COL.white), hole: std(COL.hole, { roughness: 1 }), pencil: std(COL.pencil),
  tape: std(COL.tape, { roughness: 0.6 }), context: std(COL.context, { transparent: true, opacity: 0.85 }), person: std(COL.person, { roughness: 0.7 })
};
const edgeMat = new THREE.LineBasicMaterial({ color: COL.edge, transparent: true, opacity: 0.55 });
const inkLine = new THREE.LineBasicMaterial({ color: COL.ink, depthTest: false, transparent: true, opacity: 0.9 });
const fixLine = new THREE.LineBasicMaterial({ color: COL.fix, depthTest: false, transparent: true });

// ---------------- room ----------------
const floor = new THREE.Mesh(new THREE.PlaneGeometry(16000, 16000), std(COL.floor, { roughness: 0.95 }));
floor.rotation.x = -Math.PI / 2;
floor.position.set(2500, 0, 3000);
floor.receiveShadow = true;
floor.userData.tip = "floor";
scene.add(floor);
let grid;
function makeGrid() {
  if (grid) { scene.remove(grid); grid.geometry.dispose(); grid.material.dispose(); }
  grid = new THREE.GridHelper(16000, 16, COL.gridA, COL.gridB);
  grid.position.set(2500, 0.6, 3000);
  grid.material.transparent = true; grid.material.opacity = 0.45;
  scene.add(grid);
}
makeGrid();

const pickables = [floor];
const snapBoxes = [];          // {obj, box} model boxes you can snap the tape measure to
// a flat four-cornered face that shows only from the side `inward` points to
function quadMesh(pts, inward, mat) {
  const p = pts.map(a => V3(...a));
  const g = new THREE.BufferGeometry().setFromPoints([p[0], p[1], p[2], p[0], p[2], p[3]]);
  g.computeVertexNormals();
  if (V3().fromBufferAttribute(g.attributes.normal, 0).dot(V3(...inward)) < 0) { g.setFromPoints([p[0], p[2], p[1], p[0], p[3], p[2]]); g.computeVertexNormals(); }
  return new THREE.Mesh(g, mat);
}
const wallMats = {};
// a flat face on any polygon (corners in order), showing only from the side `inward` points to
function polyMesh(pts, inward, mat) {
  if (pts.length === 4) return quadMesh(pts, inward, mat);
  const tri = THREE.ShapeUtils.triangulateShape(pts.map(p => new THREE.Vector2(p[0], p[2])), []);
  const g = new THREE.BufferGeometry().setFromPoints(tri.flat().map(i => V3(...pts[i])));
  g.computeVertexNormals();
  if (V3().fromBufferAttribute(g.attributes.normal, 0).dot(V3(...inward)) < 0) { g.setFromPoints(tri.flatMap(([a, b, c]) => [a, c, b]).map(i => V3(...pts[i]))); g.computeVertexNormals(); }
  return new THREE.Mesh(g, mat);
}
// the room's walls and floors never move: they're baked into a few objects (merge.js) once they're all made
const roomStatic = new THREE.Group(), staticPick = [];
scene.add(roomStatic);
(P.room?.walls || []).forEach(w => {
  if (w.quad) {
    const mat = w.glass ? std(COL.glass, { transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide, roughness: 0.1 })
      : w.both ? (wallMats[w.c + "2"] || (wallMats[w.c + "2"] = std(COL[w.c] ?? COL.osb, { side: THREE.DoubleSide })))
      : (wallMats[w.c] || (wallMats[w.c] = std(COL[w.c] ?? COL.osb)));
    const m = quadMesh(w.quad, w.inward, mat);
    m.receiveShadow = true; m.castShadow = !w.glass; m.userData.tip = w.name.replace(/ \((side|top|bottom|back)\)$/, "");
    roomStatic.add(m); if (!w.glass) staticPick.push(m);
    return;
  }
  const [a0, a1, y0, y1] = w.span;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(a1 - a0, y1 - y0), std(COL[w.c] || COL.osb, { side: THREE.FrontSide }));
  if (w.plane === "z") m.position.set((a0 + a1) / 2, (y0 + y1) / 2, w.at);
  else { m.rotation.y = Math.PI / 2; m.position.set(w.at, (y0 + y1) / 2, (a0 + a1) / 2); }
  m.receiveShadow = true;
  m.userData.tip = w.name;
  roomStatic.add(m); staticPick.push(m);
});
// a house: each room's floor at its level (the page's own floor is the ground)
(P.room?.floors || []).forEach(f => {
  const m = polyMesh(f.poly, [0, 1, 0], std(COL.floor, { roughness: 0.95, side: THREE.DoubleSide }));
  m.position.y += 0.5; m.receiveShadow = true; m.userData.tip = f.name; roomStatic.add(m);
});
bake(roomStatic, staticPick); pickables.push(...staticPick);
let ceiling = null;
if (P.room?.ceiling?.quad || P.room?.ceiling?.poly || P.room?.ceiling?.polys) {
  // the ceiling over the floor plan (any shape), at the height the slope gives each corner; a pitched roof comes
  // as two pieces folded along the ridge
  const c = P.room.ceiling, list = c.polys || [c.poly || c.quad], mat = std(COL.ceiling, { transparent: true, opacity: 0.3, depthWrite: false });
  ceiling = new THREE.Group();
  list.forEach(pts => {
    ceiling.add(polyMesh(pts, [0, -1, 0], mat));
    ceiling.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints([...pts, pts[0]].map(a => V3(...a))), new THREE.LineBasicMaterial({ color: COL.ceiling })));
  });
  ceiling.userData.label = { text: c.label, at: V3(...list[0][0]).add(V3(150, 0, 150)) };
  scene.add(ceiling);
} else if (P.room?.ceiling) {
  const c = P.room.ceiling, [x0, x1, z0, z1] = c.span;
  ceiling = new THREE.Group();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), std(COL.ceiling, { transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = Math.PI / 2;
  m.position.set((x0 + x1) / 2, c.y, (z0 + z1) / 2);
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(x1 - x0, z1 - z0)), new THREE.LineBasicMaterial({ color: COL.ceiling }));
  edge.rotation.x = Math.PI / 2; edge.position.copy(m.position);
  ceiling.add(m, edge);
  ceiling.userData.label = { text: c.label, at: V3(x0 + 150, c.y, z1 - 150) };
  scene.add(ceiling);
}
const ctxMats = {}, ctxMat = (c, two) => ctxMats[c + (two ? "2" : "")] || (ctxMats[c + (two ? "2" : "")] = std(c, Object.assign({ roughness: 0.8 }, two ? { side: THREE.DoubleSide } : {})));
const ctxSteps = new Map();      // step → the group of things that show from that step on (baked below)
const context = (P.room?.context || []).map(c => {
  const sz = boxSize(c.box);
  let geo = new THREE.BoxGeometry(sz.x, sz.y, sz.z);
  if (c.pipe != null) {            // a pipe along axis c.pipe (0 x, 1 y, 2 z), filling its box
    geo = new THREE.CylinderGeometry(0.5, 0.5, 1, 24);
    if (c.pipe === 0) geo.rotateZ(Math.PI / 2); if (c.pipe === 2) geo.rotateX(Math.PI / 2);
    geo.scale(sz.x, sz.y, sz.z);
  }
  if (c.mesh) {                    // a shape that isn't a box (stair winders, a tree): its own triangles, in place
    geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(c.mesh, 3)); geo.computeVertexNormals();
    geo.translate(...boxMid(c.box).negate().toArray());
  }
  const m = new THREE.Mesh(geo, c.color != null ? ctxMat(c.color, !!c.mesh) : M.context);
  m.position.copy(boxMid(c.box));
  m.castShadow = m.receiveShadow = true;
  m.userData.tip = c.name;
  if (c.color == null) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), edgeMat));
  const k = c.step || 0; if (!ctxSteps.has(k)) ctxSteps.set(k, { g: new THREE.Group(), pick: [] });
  ctxSteps.get(k).g.add(m); ctxSteps.get(k).pick.push(m);
  snapBoxes.push({ obj: m, box: c.box, mid: boxMid(c.box) });
  return { c, m };
});
ctxSteps.forEach(({ g, pick }) => { scene.add(g); bake(g, pick); pickables.push(...pick); });

// ---------------- reference person, 1.80 m ----------------
const person = new THREE.Group();
{
  const add = (geo, x, y, z) => { const m = new THREE.Mesh(geo, M.person); m.position.set(x, y, z); m.castShadow = true; m.userData.tip = "reference person, 1.80 m"; person.add(m); return m; };
  add(new THREE.CylinderGeometry(65, 55, 860, 16), -100, 430, 0);
  add(new THREE.CylinderGeometry(65, 55, 860, 16), 100, 430, 0);
  add(new THREE.BoxGeometry(400, 600, 230), 0, 1160, 0);
  add(new THREE.CylinderGeometry(50, 45, 640, 12), -250, 1140, 0);
  add(new THREE.CylinderGeometry(50, 45, 640, 12), 250, 1140, 0);
  add(new THREE.CylinderGeometry(45, 45, 90, 12), 0, 1500, 0);
  add(new THREE.SphereGeometry(110, 20, 14), 0, 1690, 0).scale.set(0.85, 1, 0.95);
  const p = P.person || [-800, 1500];
  person.position.set(p[0], 0, p[1]);
  person.rotation.y = -0.5;
  scene.add(person);
}

// ---------------- parts ----------------
const buildStep = {};
P.steps.forEach((s, i) => (s.build || []).forEach(id => { buildStep[id] = i + 1; }));
const PIV = V3(...(P.poses?.pivot || [0, 0, 0]));
const parts = new Map();

function flatQuat(up) {
  const q = new THREE.Quaternion();
  if (up === "x+") q.setFromAxisAngle(V3(0, 0, 1), 90 * DEG);
  else if (up === "x-") q.setFromAxisAngle(V3(0, 0, 1), -90 * DEG);
  else if (up === "z+") q.setFromAxisAngle(V3(1, 0, 0), -90 * DEG);
  else if (up === "z-") q.setFromAxisAngle(V3(1, 0, 0), 90 * DEG);
  else if (up === "y-") q.setFromAxisAngle(V3(1, 0, 0), 180 * DEG);
  return q;
}
function rotatedSize(size, q) {
  const out = V3();
  [V3(size.x, 0, 0), V3(0, size.y, 0), V3(0, 0, size.z)].forEach(v => { v.applyQuaternion(q); out.x += Math.abs(v.x); out.y += Math.abs(v.y); out.z += Math.abs(v.z); });
  return out;
}

P.parts.forEach(p => {
  const size = boxSize(p.box), c = boxMid(p.box);
  const g = new THREE.Group();
  g.matrixAutoUpdate = false;
  const mat = std(COL.board, { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(size.x, size.y, size.z), mat);
  mesh.castShadow = mesh.receiveShadow = true;
  const dimsTxt = [size.x, size.y, size.z].sort((a, b) => b - a).map(fmt).join(" × ");
  mesh.userData.tip = `${p.id} · ${p.name} · ${dimsTxt}`;
  mesh.userData.part = p.id;
  g.add(mesh, new THREE.LineSegments(new THREE.EdgesGeometry(mesh.geometry), edgeMat));
  const tape = new THREE.Group();
  (p.tape || []).forEach(f => {
    const a = f[0], s = f[1] === "-" ? -1 : 1, sz = size.clone();
    sz[a] = 0.8;
    const t = new THREE.Mesh(new THREE.BoxGeometry(sz.x, sz.y, sz.z), M.tape);
    t.position[a] = s * (size[a] / 2 + 0.4);
    t.userData.tip = `${p.id} · edge tape`;
    tape.add(t);
  });
  g.add(tape);
  scene.add(g);
  pickables.push(mesh);
  const up = p.up || ["x", "y", "z"].map(a => [a, size[a]]).sort((a, b) => a[1] - b[1])[0][0] + "+";
  const st = { p, g, mesh, mat, tape, size, c, up, built: false, tw: null };
  snapBoxes.push({ obj: g, box: p.box, mid: c, part: st });
  parts.set(p.id, st);
});

// Lay the loose parts out flat on the floor, in rows.
{
  const L = P.layout || { origin: [1500, 900], width: 4000, gap: 120 };
  let x = L.origin[0], z = L.origin[1], row = 0;
  parts.forEach(st => {
    const qf = flatQuat(st.up);
    let fs = rotatedSize(st.size, qf);
    st.yaw = new THREE.Quaternion();
    if (fs.z > fs.x) { st.yaw.setFromAxisAngle(V3(0, 1, 0), 90 * DEG); fs = V3(fs.z, fs.y, fs.x); }
    if (x > L.origin[0] && x + fs.x > L.origin[0] + L.width) { x = L.origin[0]; z += row + L.gap; row = 0; }
    st.slot = V3(x + fs.x / 2, fs.y / 2 + 0.5, z + fs.z / 2);
    x += fs.x + L.gap;
    row = Math.max(row, fs.z);
  });
}
const layoutMatrix = (st, up, out) => out.compose(st.slot, st.yaw.clone().multiply(flatQuat(up)), V3(1, 1, 1));

// The carcass: everything built hangs off this, posed by rot/at around the pivot.
const rigG = new THREE.Group();
rigG.matrixAutoUpdate = false;
scene.add(rigG);
const rigMatrix = (rot, at, out) => out.makeTranslation(at.x + PIV.x, at.y + PIV.y, at.z + PIV.z)
  .multiply(new THREE.Matrix4().makeRotationX(rot * DEG)).multiply(new THREE.Matrix4().makeTranslation(-PIV.x, -PIV.y, -PIV.z));
const poseOf = name => { const p = (P.poses || {})[name] || { rot: 0, at: [0, 0, 0] }; return { rot: p.rot, at: V3(...p.at) }; };

// ---------------- fittings ----------------
const items = [];
function cylMesh(at, dir, r, len, mat, from = 0) {
  const d = DIR(dir);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, Math.max(12, Math.min(40, Math.round(r)))), mat);
  m.quaternion.setFromUnitVectors(V3(0, 1, 0), d);
  m.position.copy(V3(...at)).addScaledVector(d, from + len / 2);
  return m;
}
function crossMark(at, dir) {
  const a = dir[1], g = new THREE.Group(), [b, c] = ["x", "y", "z"].filter(k => k !== a);
  [[b, c], [c, b]].forEach(([long, short]) => {
    const s = V3(); s[a] = 0.5; s[long] = 22; s[short] = 1.6;
    const m = new THREE.Mesh(new THREE.BoxGeometry(s.x, s.y, s.z), M.pencil);
    m.position.copy(V3(...at)).addScaledVector(DIR(dir), -0.35);
    g.add(m);
  });
  return g;
}
P.items.forEach(it => {
  const parent = it.on ? parts.get(it.on) : null;
  const off = parent ? parent.c : V3();
  const obj = new THREE.Group();
  let mark = null, hl = true;
  const at = it.at;
  switch (it.type) {
    case "box": {
      const m = new THREE.Mesh(new THREE.BoxGeometry(...boxSize(it.b).toArray()), M[it.c] || M.steel);
      m.position.copy(boxMid(it.b));
      obj.add(m);
      if (it.c === "timber") m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry), edgeMat));
      break;
    }
    case "cyl": obj.add(cylMesh(at, it.dir, it.r, it.len, M[it.c] || M.steel)); break;
    case "hole": {
      obj.add(cylMesh(at, it.dir, it.d / 2, 0.9, M.hole, -0.6));
      obj.add(cylMesh(at, it.dir, it.d / 2, it.depth, M.hole, 0.3));
      hl = false;
      break;
    }
    case "confirmat": {
      const out = it.dir[0] === "+" ? "-" + it.dir[1] : "+" + it.dir[1];
      obj.add(cylMesh(at, out, 5.5, 1.6, M.steel));
      obj.add(cylMesh(at, it.dir, 3.5, it.len || 50, M.steel));
      if (it.mark) { mark = crossMark(at, it.dir); mark.userData.tip = "pencil mark: confirmat"; }
      break;
    }
    case "cap": obj.add(cylMesh(at, it.dir, 7, 3, M.white)); break;
    case "pin": obj.add(cylMesh(at, it.dir, 2.5, 16, M.steel, -8)); break;
  }
  const tip = it.tip || { hole: `hole Ø${it.d}, ${it.depth} deep`, confirmat: `confirmat 7 × ${it.len || 50}`, cap: "cover cap", pin: "shelf pin" }[it.type] || it.type;
  obj.traverse(o => { if (o.isMesh) { o.userData.tip = tip; o.userData.base = o.material; o.castShadow = it.type !== "hole"; pickables.push(o); } });
  obj.position.sub(off);
  if (mark) { mark.position.sub(off); (parent ? parent.g : rigG).add(mark); }
  (parent ? parent.g : rigG).add(obj);
  const anchor = at ? V3(...at).sub(off) : boxMid(it.b).sub(off);
  items.push({ it, obj, mark, hl, anchor, parent: parent ? parent.g : rigG });
});

// ---------------- ghost of the finished build ----------------
const ghost = new THREE.Group();
P.parts.forEach(p => {
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(...boxSize(p.box).toArray())),
    Object.assign(new THREE.LineBasicMaterial({ color: COL.ghost, transparent: true, opacity: 0.35 }), { userData: { col: "ghost" } }));
  e.position.copy(boxMid(p.box));
  ghost.add(e);
});
ghost.visible = false;
scene.add(ghost);

// ---------------- labels (HTML over the canvas) ----------------
const labels = [];
function label(text, cls, getPos, show = () => true, title = "") {
  const el = document.createElement("div");
  el.className = "lbl " + cls;
  el.innerHTML = text;
  if (title) el.title = title;
  labelLayer.appendChild(el);
  const L = { el, getPos, show };
  labels.push(L);
  return L;
}
const dropLabel = L => { L.el.remove(); labels.splice(labels.indexOf(L), 1); };
const tmpV = V3();
function placeLabels() {
  const w = stage.clientWidth, h = stage.clientHeight;
  const set = (L, d, t) => { if (L.d !== d) L.el.style.display = L.d = d; if (t && L.t !== t) L.el.style.transform = L.t = t; };      // (only touch what changed)
  labels.forEach(L => {
    if (!L.show()) return set(L, "none");
    L.getPos(tmpV);
    tmpV.project(camera);
    if (tmpV.z > 1 || Math.abs(tmpV.x) > 1.2 || Math.abs(tmpV.y) > 1.2) return set(L, "none");
    set(L, "", `translate(${Math.round((tmpV.x + 1) / 2 * w)}px, ${Math.round((1 - tmpV.y) / 2 * h)}px) translate(-50%, -50%)`);
  });
}
const ui = { labels: true, dims: true, measure: false, xray: false, ghost: false, person: true, ceiling: false };
const escH = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
parts.forEach(st => label(escH(st.p.id), "part", v => v.setFromMatrixPosition(st.g.matrix), () => ui.labels, st.mesh.userData.tip));
if (ceiling) label(ceiling.userData.label.text, "note", v => v.copy(ceiling.userData.label.at), () => ui.ceiling);
label("1.80 m", "note", v => v.set(person.position.x, 1880, person.position.z), () => ui.person);
context.filter(({ c }) => !c.part).forEach(({ c, m }) => label(escH(c.name), "ctx", v => v.copy(m.position).setY(Math.min(m.position.y * 2 - 80, 900)), () => ui.labels && m.visible));

// ---------------- per-step extras: dimensions, notes, arcs ----------------
let extras = [], extraLabels = [];
function clearExtras() {
  extras.forEach(o => { o.parent && o.parent.remove(o); o.traverse(c => c.geometry && c.geometry.dispose()); });
  extraLabels.forEach(dropLabel);
  extras = []; extraLabels = [];
}
function lineObj(pts, mat) {
  const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), mat);
  l.renderOrder = 10;
  return l;
}
function buildExtras(s) {
  clearExtras();
  (s.dims || []).forEach(d => {
    const st = d.on ? parts.get(d.on) : null, parent = st ? st.g : rigG, o = st ? st.c : V3();
    const a = V3(...d.a).sub(o), b = V3(...d.b).sub(o), off = V3(...(d.off || [0, 0, 0]));
    const a2 = a.clone().add(off), b2 = b.clone().add(off), g = new THREE.Group();
    const len = a.distanceTo(b), dirv = b.clone().sub(a).normalize();
    let tick = off.clone().normalize();
    if (tick.lengthSq() < 0.5) tick = Math.abs(dirv.y) < 0.9 ? V3(0, 1, 0) : V3(1, 0, 0);
    const tk = Math.min(18, len * 0.25 + 4);
    g.add(lineObj([a2, b2], inkLine));
    if (off.lengthSq() > 1) g.add(lineObj([a, a2.clone().addScaledVector(off.clone().normalize(), 20)], inkLine), lineObj([b, b2.clone().addScaledVector(off.clone().normalize(), 20)], inkLine));
    [a2, b2].forEach(p => g.add(lineObj([p.clone().addScaledVector(tick, -tk), p.clone().addScaledVector(tick, tk)], inkLine)));
    g.userData.dim = true;
    g.visible = ui.dims;
    parent.add(g); extras.push(g);
    const mid = a2.clone().add(b2).multiplyScalar(0.5);
    extraLabels.push(label(d.text || fmt(len), "dim", v => v.copy(mid).applyMatrix4(parent.matrixWorld), () => ui.dims));
  });
  (s.note || []).forEach(([x, y, z, t]) => extraLabels.push(label(t, "note", v => v.set(x, y, z))));
  (s.arcs || []).forEach(a => {
    const pts = [];
    for (let k = 0; k <= 60; k++) { const t = (a.a[0] + (a.a[1] - a.a[0]) * k / 60) * DEG; pts.push(V3(a.x, a.c[0] + a.r * Math.sin(t), a.c[1] + a.r * Math.cos(t))); }
    const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), a.bad
      ? new THREE.LineDashedMaterial({ color: COL.fix, dashSize: 60, gapSize: 40, depthTest: false, transparent: true })
      : new THREE.LineBasicMaterial({ color: COL.ink, depthTest: false, transparent: true }));
    l.computeLineDistances(); l.renderOrder = 10;
    scene.add(l); extras.push(l);
    const m = (a.a[0] + a.a[1]) / 2 * DEG, at = V3(a.x, a.c[0] + a.r * Math.sin(m) + 90, a.c[1] + a.r * Math.cos(m));
    extraLabels.push(label(a.text, a.bad ? "note bad" : "note", v => v.copy(at)));
  });
}

// ---------------- step state ----------------
const stepPose = n => { let p = null; for (let i = 0; i < n; i++) if (P.steps[i]?.pose) p = P.steps[i].pose; return p || "final"; };
let cur = 0;
let rig = poseOf(stepPose(1)), rigTw = null;
const rigM = new THREE.Matrix4();
const tmpM = new THREE.Matrix4();

function targetMatrix(st, n, rigMat, out) {
  if (st.built) return out.multiplyMatrices(rigMat, tmpM.makeTranslation(st.c.x, st.c.y, st.c.z));
  const up = (P.steps[n - 1].flip || {})[st.p.id] || st.up;
  return layoutMatrix(st, up, out);
}

function applyStep(n, animate) {
  redraw(true);
  const s = P.steps[n - 1], prev = cur;
  cur = n;
  const now = performance.now(), dur = animate ? (s.duration || 1000) : 0;
  // carcass pose
  const tp = poseOf(stepPose(n));
  rigTw = dur ? { from: { rot: rig.rot, at: rig.at.clone() }, to: tp, t0: now, dur } : null;
  if (!dur) rig = tp;
  const finalRig = rigMatrix(tp.rot, tp.at, new THREE.Matrix4());
  // parts
  let k = 0;
  parts.forEach(st => {
    const was = st.built, before = new THREE.Matrix4().copy(st.g.matrix);
    st.built = (buildStep[st.p.id] || Infinity) <= n;
    const isNew = buildStep[st.p.id] === n;
    st.mat.color.setHex(isNew ? COL.boardNew : COL.board);
    st.tape.visible = n >= (P.tapeStep || 1);
    const pf = prev ? (P.steps[prev - 1].flip || {})[st.p.id] : null, nf = (s.flip || {})[st.p.id];
    const moved = was !== st.built || (!st.built && (pf || st.up) !== (nf || st.up));
    if (dur && moved && prev) {
      const pos = V3(), q = new THREE.Quaternion();
      before.decompose(pos, q, V3());
      const delay = st.built && !was ? 260 * k++ : 0;
      st.tw = { pos, q, t0: now + delay, dur: Math.max(900, Math.min(dur, 1400)), lift: Math.min(700, 0.6 * Math.max(st.size.x, st.size.y, st.size.z)) };
    } else st.tw = null;
  });
  // fittings
  items.forEach(I => {
    const { it } = I;
    I.obj.visible = it.step <= n && (it.until == null || n < it.until);
    if (I.mark) I.mark.visible = it.mark <= n && n < it.step;
    const red = I.hl && it.step === n;
    I.obj.traverse(o => { if (o.isMesh) o.material = red ? M.fix : o.userData.base; });
    if (I.mark) I.mark.traverse(o => { if (o.isMesh) o.material = it.mark === n ? M.fix : M.pencil; });
  });
  context.forEach(({ c, m }) => { m.visible = (c.step || 0) <= n; });
  ctxSteps.forEach(({ g }, k) => { g.visible = k <= n; });
  if (s.ceiling) setToggle("ceiling", true);
  buildExtras(s);
  frameCamera(s, n, finalRig, animate && prev);
  syncNow();
  renderPanel();
  history.replaceState(null, "", `${wsId ? `?w=${encodeURIComponent(wsId)}` : `?d=${entry.id}`}#${n}`);
}

function syncNow() {
  redraw(true);
  rigMatrix(rig.rot, rig.at, rigM);
  rigG.matrix.copy(rigM);
  parts.forEach(st => { if (!st.tw) targetMatrix(st, cur, rigM, st.g.matrix); });
  scene.updateMatrixWorld();
}

// ---------------- camera framing ----------------
let camTw = null;
function frameCamera(s, n, finalRig, animate) {
  const box = new THREE.Box3();
  const ids = s.focus || (s.build && s.build.length ? s.build : null) ||
    ([...parts.values()].some(st => st.built) ? [...parts.values()].filter(st => st.built).map(st => st.p.id) : [...parts.keys()]);
  if (s.focusBox) { const b = s.focusBox; box.set(V3(b[0], b[2], b[4]), V3(b[1], b[3], b[5])); }
  else ids.forEach(id => {
    const st = parts.get(id); if (!st) return;
    const m = targetMatrix(st, n, finalRig, new THREE.Matrix4());
    const hb = st.size.clone().multiplyScalar(0.5);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) box.expandByPoint(V3(sx * hb.x, sy * hb.y, sz * hb.z).applyMatrix4(m));
  });
  // nothing to build (a house with only furniture): frame the whole house instead
  if (box.isEmpty()) (P.room?.walls || []).forEach(w => (w.quad || []).forEach(q => box.expandByPoint(V3(...q))));
  const ctr = box.getCenter(V3()), r = Math.max(450, box.getSize(V3()).length() / 2);
  const vf = camera.fov * DEG / 2, hf = Math.atan(Math.tan(vf) * camera.aspect);
  const dist = r / Math.sin(Math.min(vf, hf)) * 1.15;
  const dir = V3(...(s.view || [0.62, 0.5, 1])).normalize();
  const pos = ctr.clone().addScaledVector(dir, dist);
  if (animate) camTw = { p0: camera.position.clone(), t0p: controls.target.clone(), p1: pos, t1: ctr, start: performance.now(), dur: 1100 };
  else { camera.position.copy(pos); controls.target.copy(ctr); camTw = null; }
  home = { pos, ctr };
}
let home = null;
controls.addEventListener("start", () => { camTw = null; });

// ---------------- animation loop ----------------
const ease = t => t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const pA = V3(), qA = new THREE.Quaternion(), sA = V3();
function tick(now) {
  let moving = !!(rigTw || camTw); parts.forEach(st => { if (st.tw) moving = true; });
  if (camTw) {
    const t = Math.min(1, (now - camTw.start) / camTw.dur), e = ease(t);
    camera.position.lerpVectors(camTw.p0, camTw.p1, e);
    controls.target.lerpVectors(camTw.t0p, camTw.t1, e);
    if (t >= 1) camTw = null;
  }
  const moved = controls.update();
  if (!(moving || moved || needDraw > 0 || now - lastDraw > 1000)) { requestAnimationFrame(tick); return; }
  if (needDraw > 0) needDraw--;
  if (moving) shadowsDirty = true;
  if (rigTw) {
    const t = Math.min(1, (now - rigTw.t0) / rigTw.dur), e = ease(t);
    rig = { rot: rigTw.from.rot + (rigTw.to.rot - rigTw.from.rot) * e, at: rigTw.from.at.clone().lerp(rigTw.to.at, e) };
    if (t >= 1) rigTw = null;
  }
  rigMatrix(rig.rot, rig.at, rigM);
  rigG.matrix.copy(rigM);
  parts.forEach(st => {
    targetMatrix(st, cur, rigM, st.g.matrix);
    if (st.tw) {
      const t = Math.max(0, Math.min(1, (now - st.tw.t0) / st.tw.dur)), e = ease(t);
      st.g.matrix.decompose(pA, qA, sA);
      pA.lerpVectors(st.tw.pos, pA, e).y += st.tw.lift * Math.sin(Math.PI * e);
      qA.slerpQuaternions(st.tw.q, qA.clone(), e);
      st.g.matrix.compose(pA, qA, sA.set(1, 1, 1));
      if (t >= 1) st.tw = null;
    }
  });
  scene.updateMatrixWorld();
  if (shadowsDirty) { renderer.shadowMap.needsUpdate = true; shadowsDirty = false; }
  renderer.render(scene, camera); lastDraw = now;
  placeLabels();
  updateMeasure();
  requestAnimationFrame(tick);
}

function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  redraw();
}
new ResizeObserver(resize).observe(stage);
resize();

// ---------------- picking: hover readout and tape measure ----------------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const read = $("#b-read");
function pick(ev) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set((ev.clientX - r.left) / r.width * 2 - 1, -(ev.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const vis = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  return ray.intersectObjects(pickables, false).find(h => vis(h.object));
}
const toScreen = v => { const p = v.clone().project(camera); const r = renderer.domElement.getBoundingClientRect(); return [(p.x + 1) / 2 * r.width, (1 - p.y) / 2 * r.height]; };
function snap(hit, ev) {
  const r = renderer.domElement.getBoundingClientRect(), mx = ev.clientX - r.left, my = ev.clientY - r.top;
  // 1. the nearest board corner, hole centre or fitting within 10 px
  let best = null, bd = 10;
  const tryPt = (w, what) => { const [sx, sy] = toScreen(w), d = Math.hypot(sx - mx, sy - my); if (d < bd) { bd = d; best = { p: w, what }; } };
  items.forEach(I => {
    if (!I.obj.visible && !(I.mark && I.mark.visible)) return;
    tryPt(I.anchor.clone().applyMatrix4(I.parent.matrixWorld), I.obj.children[0]?.userData.tip || "");
  });
  snapBoxes.forEach(sb => {
    if (!sb.obj.visible) return;
    const b = sb.box;
    for (const x of [b[0], b[1]]) for (const y of [b[2], b[3]]) for (const z of [b[4], b[5]]) {
      const w = V3(x, y, z);
      if (sb.part) w.sub(sb.mid).applyMatrix4(sb.obj.matrixWorld);
      tryPt(w, (sb.part ? sb.part.p.id : sb.obj.userData.tip) + " · corner");
    }
  });
  if (best) return best;
  if (!hit) return null;
  // 2. corners and edges of the box under the pointer
  const mmPerPx = 2 * hit.distance * Math.tan(camera.fov * DEG / 2) / r.height, tol = 12 * mmPerPx;
  const src = srcOf(hit), sb = snapBoxes.find(b => { let o = src; while (o) { if (o === b.obj) return true; o = o.parent; } return false; });
  if (!sb) return { p: hit.point.clone(), what: tipOf(hit) };
  const inv = new THREE.Matrix4().copy(sb.obj.matrixWorld).invert();
  const local = hit.point.clone().applyMatrix4(inv).add(sb.part ? sb.mid : V3());
  if (!sb.part) local.copy(hit.point);
  const b = sb.box;
  ["x", "y", "z"].forEach((a, i) => { [b[2 * i], b[2 * i + 1]].forEach(e => { if (Math.abs(local[a] - e) < tol) local[a] = e; }); });
  const world = sb.part ? local.clone().sub(sb.mid).applyMatrix4(sb.obj.matrixWorld) : local;
  return { p: world, what: tipOf(hit) };
}
const meas = { pts: [], line: null, dots: [], lbl: null, hover: null };
const hoverDot = label("", "mdot hover", v => v.copy(meas.hover || V3()), () => ui.measure && !!meas.hover);
function clearMeasure() {
  meas.pts = []; meas.what = []; meas.dots.forEach(dropLabel); meas.dots = [];
  if (meas.line) { scene.remove(meas.line); meas.line.geometry.dispose(); meas.line = null; }
  if (meas.lbl) { dropLabel(meas.lbl); meas.lbl = null; }
  if (ui.measure) read.innerHTML = "<b>Tape measure</b> Click a first point. Corners, edges and holes snap.";
}
function addMeasurePoint(p, what) {
  if (meas.pts.length === 2) clearMeasure();
  meas.pts.push(p.clone());
  (meas.what = meas.what || []).push((what || "").split(" · ")[0]);
  const q = p.clone();
  meas.dots.push(label("", "mdot", v => v.copy(q), () => ui.measure));
  if (meas.pts.length === 2) {
    const [a, b] = meas.pts, d = a.distanceTo(b);
    meas.line = lineObj([a, b], fixLine);
    scene.add(meas.line);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    meas.lbl = label(`${fmt(d)} mm`, "dim meas", v => v.copy(mid), () => ui.measure);
    read.innerHTML = `<b>${fmt(d)} mm</b> <span>${meas.what.filter(Boolean).join(" → ")}${meas.what.some(Boolean) ? " · " : ""}along the wall ${fmt(Math.abs(b.x - a.x))} · up ${fmt(Math.abs(b.y - a.y))} · out from the wall ${fmt(Math.abs(b.z - a.z))}</span>`;
  } else read.innerHTML = "<b>Tape measure</b> Now click the second point.";
}
function updateMeasure() { /* labels follow by themselves */ }

let down = null, hoverReq = null;
renderer.domElement.addEventListener("pointerdown", e => { down = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener("pointerup", e => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  if (ui.measure) { const s = snap(pick(e), e); if (s) addMeasurePoint(s.p, s.what); }
});
renderer.domElement.addEventListener("pointermove", e => {
  if (e.buttons || hoverReq) return;
  hoverReq = requestAnimationFrame(() => {
    hoverReq = null;
    const h = pick(e);
    if (ui.measure) { const s = snap(h, e); meas.hover = s ? s.p : null; return; }
    read.textContent = h ? tipOf(h) : "";
  });
});
renderer.domElement.addEventListener("pointerleave", () => { meas.hover = null; if (!ui.measure) read.textContent = ""; });

// ---------------- toolbar ----------------
function setToggle(k, v) {
  ui[k] = v; redraw(true);
  const b = root.querySelector(`[data-t="${k}"]`);
  if (b) b.setAttribute("aria-pressed", String(v));
  if (k === "xray") parts.forEach(st => { st.mat.transparent = v; st.mat.opacity = v ? 0.28 : 1; st.mat.depthWrite = !v; st.mat.needsUpdate = true; });
  if (k === "ghost") ghost.visible = v;
  if (k === "person") person.visible = v;
  if (k === "ceiling" && ceiling) ceiling.visible = v;
  if (k === "dims") extras.forEach(o => { if (o.userData.dim) o.visible = v; });
  if (k === "measure") { root.classList.toggle("measuring", v); if (v) clearMeasure(); else { clearMeasure(); read.textContent = ""; } }
}
root.querySelectorAll("[data-t]").forEach(b => b.addEventListener("click", () => setToggle(b.dataset.t, !ui[b.dataset.t])));
Object.keys(ui).forEach(k => setToggle(k, ui[k]));
$("[data-act=fit]").addEventListener("click", () => { if (home) camTw = { p0: camera.position.clone(), t0p: controls.target.clone(), p1: home.pos, t1: home.ctr, start: performance.now(), dur: 700 }; });
$("[data-act=replay]").addEventListener("click", () => { if (cur > 1) { applyStep(cur - 1, false); applyStep(cur + 1, true); } });

// ---------------- step panel ----------------
const store = {
  get() { try { return JSON.parse(localStorage.getItem(P.storeKey || `build:${P.id}:done`) || "{}") || {}; } catch (e) { return {}; } },
  set(v) { try { localStorage.setItem(P.storeKey || `build:${P.id}:done`, JSON.stringify(v)); } catch (e) {} }
};
let done = store.get();
const dots = $("#b-dots");
let ph = "";
P.steps.forEach((s, i) => {
  if (s.phase !== ph) { ph = s.phase; dots.insertAdjacentHTML("beforeend", `<span class="ph" title="${P.phases?.[ph] || ""}">${ph}</span>`); }
  dots.insertAdjacentHTML("beforeend", `<button type="button" data-n="${i + 1}" title="${i + 1}. ${s.title.replace(/"/g, "&quot;")}">${i + 1}</button>`);
});
dots.addEventListener("click", e => { const b = e.target.closest("button[data-n]"); if (b) go(+b.dataset.n); });
function renderPanel() {
  const s = P.steps[cur - 1];
  $("#b-n").textContent = `Step ${cur} of ${N}`;
  $("#b-ph").textContent = `${s.phase} · ${P.phases?.[s.phase] || ""}`;
  $("#b-step").innerHTML = `<h2>${s.title}</h2>${s.sub ? `<p class="sub">${s.sub}</p>` : ""}
    <ol class="do">${(s.do || []).map(d => `<li>${d}</li>`).join("")}</ol>
    ${s.parts?.length ? `<div class="chips">${s.parts.map(p => `<span>${p}</span>`).join("")}</div>` : ""}
    ${s.warn ? `<div class="warn"><i>!</i><span>${s.warn}</span></div>` : ""}
    ${s.check ? `<div class="check"><i>✓</i><span>${s.check}</span></div>` : ""}`;
  $("[data-act=prev]").disabled = cur <= 1;
  $("[data-act=next]").disabled = cur >= N;
  const tb = $("[data-act=done]");
  tb.textContent = done[cur] ? "Done ✓" : "Mark done";
  tb.setAttribute("aria-pressed", String(!!done[cur]));
  dots.querySelectorAll("button").forEach(b => {
    const n = +b.dataset.n;
    b.classList.toggle("done", !!done[n]);
    if (n === cur) b.setAttribute("aria-current", "step"); else b.removeAttribute("aria-current");
  });
  const c = Object.values(done).filter(Boolean).length;
  $("#b-bar").style.width = (100 * c / N) + "%";
  $("#b-count").textContent = `${c}/${N} done`;
}
$("[data-act=done]").addEventListener("click", () => { done = store.get(); done[cur] = !done[cur]; store.set(done); renderPanel(); });
const go = n => { n = Math.max(1, Math.min(N, n)); if (n !== cur) applyStep(n, true); };
$("[data-act=prev]").addEventListener("click", () => go(cur - 1));
$("[data-act=next]").addEventListener("click", () => go(cur + 1));
addEventListener("keydown", e => {
  if (e.target.closest("input, select, textarea") || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === "ArrowRight") { go(cur + 1); e.preventDefault(); }
  else if (e.key === "ArrowLeft") { go(cur - 1); e.preventDefault(); }
  else if (e.key === "m" || e.key === "M") setToggle("measure", !ui.measure);
  else if (e.key === "Escape" && ui.measure) clearMeasure();
});

// start on the step in the link, else the first one not done yet
const fromHash = parseInt(location.hash.slice(1), 10);
let first = 1;
while (first < N && done[first]) first++;
applyStep(fromHash >= 1 && fromHash <= N ? fromHash : first, false);
addEventListener("hashchange", () => { const n = parseInt(location.hash.slice(1), 10); if (n >= 1 && n <= N) go(n); });
root.classList.add("b-ready");
window.builder = { P, parts, items, camera, controls, scene, go, get step() { return cur; } };   // for poking at it from the console
// the sun/moon switch in the menu (or the computer) changed light/dark: recolour the scene in place
onTheme(d => {
  if (d === dark) return;
  redraw(true);
  const from = Object.assign({}, COL);
  dark = d; Object.assign(COL, d ? PAL.dark : PAL.light);
  recolour(scene, from, COL, [...Object.values(M), edgeMat, inkLine, fixLine]);
  hemi.intensity = d ? 1.4 : 1.6; sun.intensity = d ? 1.3 : 1.7;
  makeGrid();
});
requestAnimationFrame(tick);

// keep the viewer under the sticky menu
const nav = document.querySelector(".site-nav");
const setNav = () => document.documentElement.style.setProperty("--nav-h", (nav ? nav.offsetHeight : 0) + "px");
setNav(); addEventListener("resize", setNav);
