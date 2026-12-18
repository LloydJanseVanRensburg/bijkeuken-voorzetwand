// The floor plan on the Workshop's Room tab: the room seen from above, to scale, with every wall's length on it.
// Drag a corner to move it (it snaps to the grid and lines up with the corners next to it, so right angles stay
// right), click a wall to pick it, double-click a wall to put a corner in it, double-click a corner to take it out.
// Things in the room show as their footprints, so you see what a change does to them. The other rooms on the same
// level are drawn too (click one to edit it), and the level below as dashed lines, to line the walls up with.
import { wallsOf, wallAngle, roomShell, openSpot, doorSwings, swingPath } from "./room.js";
import { r1, esc } from "./geom.js";

const NS = "http://www.w3.org/2000/svg";

// opts: { room: () => the room being edited, others: () => [{ R, i, name, area, below }], items: () => [[x0, x1, z0, z1, name, kind]],
//         selWall, grid: () => mm, pick(wall), pickRoom(i), moved(), done(), split(wall, at), remove(corner) }
export function planEditor(host, opts) {
  let drag = null, view = null;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "plan");
  svg.setAttribute("role", "img");
  host.replaceChildren(svg);

  function render() {
    const R = opts.room(), W = wallsOf(R), sh = roomShell(R), O = opts.others ? opts.others() : [], same = O.filter(o => !o.below);
    const all = [R, ...same.map(o => o.R)].flatMap(r => r.plan), xs = all.map(p => p.x), zs = all.map(p => p.z);
    // keep the frame steady while dragging, so the plan doesn't swim under the pointer
    if (!drag || !view) {
      const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs), 1000), m = span * 0.14;
      view = [Math.min(...xs) - m, Math.min(...zs) - m, Math.max(...xs) - Math.min(...xs) + 2 * m, Math.max(...zs) - Math.min(...zs) + 2 * m];
    }
    const [vx, vz, vw, vh] = view, u = Math.max(vw, vh) / 100;     // u: one hundredth of the view, for text and dots
    svg.setAttribute("viewBox", view.join(" "));
    svg.setAttribute("aria-label", `Floor plan: ${W.length} walls, ${W.map(w => `${w.name} ${r1(w.len)}`).join(", ")}`);
    let s = "";
    // grid: 100 mm and 1 m
    for (const step of [100, 1000]) {
      if (step === 100 && vw > 9000) continue;
      let d = "";
      for (let x = Math.ceil(vx / step) * step; x <= vx + vw; x += step) d += `M${x} ${vz}V${vz + vh}`;
      for (let z = Math.ceil(vz / step) * step; z <= vz + vh; z += step) d += `M${vx} ${z}H${vx + vw}`;
      s += `<path d="${d}" class="${step === 100 ? "g1" : "g2"}"/>`;
    }
    const pts = r => r.plan.map(p => `${p.x},${p.z}`).join(" ");
    O.filter(o => o.below).forEach(o => { s += `<polygon points="${pts(o.R)}" class="below"/>`; });
    same.forEach(o => { s += `<polygon points="${pts(o.R)}" class="other" data-room="${o.i}"><title>${esc(o.name)}: click to edit</title></polygon>`; });
    s += `<polygon points="${pts(R)}" class="floor"/>`;
    sh.spaces.forEach(sp => { s += `<polygon points="${sp.foot.map(p => p.join(",")).join(" ")}" class="${sp.solid ? "solid" : "space"}"><title>${esc(sp.name)}</title></polygon>`; });
    [R, ...same.map(o => o.R)].forEach(r => doorSwings(r).forEach(d => { s += `<path d="${swingPath(d)}" class="swing"><title>${esc(d.name || "door")}</title></path>`; }));
    opts.items().forEach(([x0, x1, z0, z1, name, kind, st]) => {
      s += `<rect x="${x0}" y="${z0}" width="${x1 - x0}" height="${z1 - z0}" class="it ${kind}${st ? " stairs" : ""}"><title>${esc(name)}</title></rect>`;
      // stairs: every tread, and the walking line up to an arrow at the top
      if (st) {
        const P = q => q.map(p => p.join(",")).join(" "), L = st.line, a = L[L.length - 2], b = L[L.length - 1], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / n, uz = (b[1] - a[1]) / n;
        [...st.low, ...st.high].forEach(q => { s += `<polygon class="tread" points="${P(q)}"/>`; });
        s += `<polyline class="wline" points="${P(L)}"/><polygon class="warrow" points="${P([[b[0] + ux * 90, b[1] + uz * 90], [b[0] - uz * 70, b[1] + ux * 70], [b[0] + uz * 70, b[1] - ux * 70]])}"/>`;
      }
    });
    W.forEach(w => {
      const sel = w.i === opts.selWall(), mid = [(w.p0[0] + w.p1[0]) / 2, (w.p0[1] + w.p1[1]) / 2];
      s += `<line x1="${w.p0[0]}" y1="${w.p0[1]}" x2="${w.p1[0]}" y2="${w.p1[1]}" class="wall${w.hide ? " open" : ""}${sel ? " sel" : ""}"/>`;
      // a wide, invisible line on top: easy to hit with the mouse or a finger
      s += `<line x1="${w.p0[0]}" y1="${w.p0[1]}" x2="${w.p1[0]}" y2="${w.p1[1]}" class="hit" data-wall="${w.i}"><title>${esc(w.name)}: ${r1(w.len)} (double-click to add a corner here)</title></line>`;
      // its length, outside the room, reading along the wall
      let ang = wallAngle(w); if (ang > 90 && ang <= 270) ang -= 180;
      const at = [mid[0] - w.n[0] * u * 3.2, mid[1] - w.n[1] * u * 3.2];
      s += `<text x="${at[0]}" y="${at[1]}" transform="rotate(${ang} ${at[0]} ${at[1]})" class="len${sel ? " sel" : ""}" style="font-size:${u * 2.6}px" dominant-baseline="middle">${r1(w.len)}</text>`;
      s += `<text x="${mid[0] + w.n[0] * u * 3}" y="${mid[1] + w.n[1] * u * 3}" class="num" style="font-size:${u * 2.1}px" dominant-baseline="middle">${w.i + 1}</text>`;
    });
    // every room's name and floor area in its middle
    [{ R, name: opts.roomName?.() }, ...same].forEach(o => {
      if (!o.name || (same.length === 0 && !opts.always)) return;
      const c = openSpot(o.R), a = o.area ?? opts.area?.();
      s += `<text x="${c[0]}" y="${c[1]}" class="rname" style="font-size:${u * 2.6}px" dominant-baseline="middle">${esc(o.name)}</text>`;
      if (a != null) s += `<text x="${c[0]}" y="${c[1] + u * 3.2}" class="rname" style="font-size:${u * 2.1}px" dominant-baseline="middle">${a.toFixed(1)} m²</text>`;
    });
    R.plan.forEach((p, k) => { s += `<circle cx="${p.x}" cy="${p.z}" r="${u * 1.3}" class="corner${drag?.k === k ? " on" : ""}" data-corner="${k}"><title>corner ${k + 1}: ${r1(p.x)}, ${r1(p.z)}</title></circle>`; });
    if (drag) { const p = R.plan[drag.k]; s += `<text x="${p.x + u * 2}" y="${p.z - u * 2}" class="read" style="font-size:${u * 2.4}px">${r1(p.x)}, ${r1(p.z)}</text>`; }
    svg.innerHTML = s;
  }

  const toPlan = e => { const m = svg.getScreenCTM().inverse(), p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m); return [p.x, p.y]; };
  const mmPerPx = () => 1 / svg.getScreenCTM().a;
  // Double-clicks are spotted here rather than with the dblclick event: the plan is redrawn after every click,
  // so the second click lands on a new element and the browser never sends dblclick.
  let last = null;
  const twice = key => { const t = performance.now(), hit = last && last.key === key && t - last.t < 450; last = hit ? null : { key, t }; return hit; };
  svg.addEventListener("pointerdown", e => {
    if (e.button !== 0) return;
    const c = e.target.closest("[data-corner]"), w = e.target.closest("[data-wall]"), rm = e.target.closest("[data-room]");
    if (rm) { last = null; return opts.pickRoom?.(+rm.dataset.room); }
    if (c) {
      if (twice("c" + c.dataset.corner)) { e.preventDefault(); return opts.remove(+c.dataset.corner); }
      drag = { k: +c.dataset.corner, moved: false }; svg.setPointerCapture(e.pointerId); e.preventDefault(); render();
    } else if (w) {
      const i = +w.dataset.wall;
      if (twice("w" + i)) {
        // the new corner goes where you clicked, on the grid, at least 50 from either end
        const W = wallsOf(opts.room())[i], [x, z] = toPlan(e), g = opts.grid() || 1;
        const a = Math.round(((x - W.p0[0]) * W.u[0] + (z - W.p0[1]) * W.u[1]) / g) * g;
        return opts.split(i, Math.min(Math.max(a, 50), W.len - 50));
      }
      opts.pick(i);
    } else last = null;
  });
  svg.addEventListener("pointermove", e => {
    if (!drag) return;
    const R = opts.room(), n = R.plan.length, [x, z] = toPlan(e), g = opts.grid() || 1, tol = 8 * mmPerPx();
    let px = Math.round(x / g) * g, pz = Math.round(z / g) * g;
    // line up with the corners either side (and any other corner) within a few pixels: right angles stay right
    const others = [...R.plan.filter((_, i) => i !== drag.k), ...(opts.others ? opts.others() : []).flatMap(o => o.R.plan)];
    const near = (v, key) => { let best = null, bd = tol; others.forEach(o => { const d = Math.abs(o[key] - v); if (d < bd) { bd = d; best = o[key]; } }); return best; };
    const sx = near(x, "x"), sz = near(z, "z");
    if (!e.altKey) { if (sx != null) px = sx; if (sz != null) pz = sz; }
    const p = R.plan[drag.k];
    if (p.x === px && p.z === pz) return;
    p.x = r1(px); p.z = r1(pz); drag.moved = true;
    render(); opts.moved();
  });
  const end = () => { if (!drag) return; const moved = drag.moved; drag = null; view = null; if (moved) opts.done(); else render(); };
  svg.addEventListener("pointerup", end);
  svg.addEventListener("pointercancel", end);
  return { render };
}
