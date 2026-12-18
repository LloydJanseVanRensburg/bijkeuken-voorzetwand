// Fewer draw calls: a room is hundreds of small faces and lines, and the GPU pays per object, not per triangle.
// bake() turns everything under a group into one mesh per material (and one set of lines per line material), in
// place. The tips (what the mouse is over) are kept per triangle: tipOf(hit) reads them back.
import * as THREE from "three";

const KEEP = Symbol("keep");
export const keepApart = o => { o.userData[KEEP] = true; return o; };      // a child bake() leaves as it is

// one geometry from many, each moved by its own matrix: positions and normals, no index
function joinMeshes(list) {
  let n = 0;
  const parts = list.map(({ geo, m }) => { const g = geo.index ? geo.toNonIndexed() : geo; n += g.attributes.position.count; return { g, own: g !== geo, m }; });
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), nm = new THREE.Matrix3(), v = new THREE.Vector3();
  let k = 0;
  parts.forEach(({ g, own, m }) => {
    if (!g.attributes.normal) g.computeVertexNormals();
    nm.getNormalMatrix(m);
    const P = g.attributes.position, N = g.attributes.normal;
    for (let i = 0; i < P.count; i++, k++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); pos[k * 3] = v.x; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z;
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor[k * 3] = v.x; nor[k * 3 + 1] = v.y; nor[k * 3 + 2] = v.z;
    }
    if (own) g.dispose();
  });
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3)); out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  out.computeBoundingSphere(); out.computeBoundingBox();
  return out;
}
// lines (strips or segments) as one set of segments
function joinLines(list) {
  const a = [], v = new THREE.Vector3(), w = new THREE.Vector3();
  list.forEach(({ geo, m, strip }) => {
    const P = geo.attributes.position, idx = geo.index;
    const at = i => (idx ? idx.getX(i) : i), count = idx ? idx.count : P.count;
    for (let i = 0; i + 1 < count; i += strip ? 1 : 2) {
      v.fromBufferAttribute(P, at(i)).applyMatrix4(m); w.fromBufferAttribute(P, at(i + 1)).applyMatrix4(m);
      a.push(v.x, v.y, v.z, w.x, w.y, w.z);
    }
  });
  const out = new THREE.BufferGeometry(); out.setAttribute("position", new THREE.Float32BufferAttribute(a, 3));
  out.computeBoundingSphere();
  return out;
}

// Bake everything under `group` (except children marked keepApart, which are baked on their own). `pickable` is the
// list of meshes the mouse can hit; it's updated to the baked ones. Returns the number of objects it now draws.
export function bake(group, pickable = null) {
  const pick = new Set(pickable || []);
  if (pickable) pickable.length = 0;
  return bakeIn(group, pickable, pick);
}
function bakeIn(group, pickable, pick) {
  group.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert(), buckets = new Map(), apart = [];
  const visit = o => o.children.forEach(c => {
    if (c.userData[KEEP]) { apart.push(c); return; }
    if (!c.visible) return;
    if (c.isMesh || c.isLine) {
      const mat = c.material, line = !c.isMesh;
      const key = [line ? "L" : "M", mat.uuid, c.castShadow, c.receiveShadow, c.renderOrder, pick.has(c)].join("|");
      if (!buckets.has(key)) buckets.set(key, { mat, line, cast: c.castShadow, recv: c.receiveShadow, order: c.renderOrder, pick: pick.has(c), dashed: !!mat.isLineDashedMaterial, list: [] });
      buckets.get(key).list.push({ geo: c.geometry, m: new THREE.Matrix4().multiplyMatrices(inv, c.matrixWorld), strip: c.isLine && !c.isLineSegments, tip: c.userData.tip, obj: c });
    }
    visit(c);
  });
  visit(group);
  const old = group.children.filter(c => !c.userData[KEEP]);
  old.forEach(c => group.remove(c));
  const used = new Set();
  buckets.forEach(b => {
    let o;
    if (b.line) { o = new THREE.LineSegments(joinLines(b.list), b.mat); if (b.dashed) o.computeLineDistances(); }
    else {
      o = new THREE.Mesh(joinMeshes(b.list), b.mat);
      // the tip for each run of triangles
      let t = 0; const tips = [];
      b.list.forEach(({ geo, tip, obj }) => { t += (geo.index ? geo.index.count : geo.attributes.position.count) / 3; tips.push([t, tip || "", obj]); });
      o.userData.tips = tips;
    }
    o.castShadow = b.cast; o.receiveShadow = b.recv; o.renderOrder = b.order;
    group.add(o); if (b.pick && pickable) pickable.push(o);
    b.list.forEach(x => used.add(x.geo));
  });
  used.forEach(g => { if (!g.userData.shared) g.dispose(); });
  return buckets.size + apart.reduce((n, c) => n + bakeIn(c, pickable, pick), 0);
}

// the object (before baking) the mouse is over
export function srcOf(hit) {
  const u = hit.object.userData;
  if (!u.tips || hit.faceIndex == null) return hit.object;
  for (const [end, , src] of u.tips) if (hit.faceIndex < end) return src;
  return hit.object;
}
// what the mouse is over: a baked mesh keeps a tip per run of triangles
export function tipOf(hit) {
  const u = hit.object.userData;
  if (u.tip || !u.tips || hit.faceIndex == null) return u.tip || "";
  for (const [end, tip] of u.tips) if (hit.faceIndex < end) return tip;
  return "";
}
