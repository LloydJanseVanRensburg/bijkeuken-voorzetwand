/* Small tool drawings for the build guides: one 240 × 150 picture per action.
   Every tool is drawn with its tip at 0,0 and its body straight up, then placed with (x, y, angle):
   0 points down, 90 points left, -90 points right, 180 points up. Colours come from the page (var(--…)). */
window.Shots = (() => {
  "use strict";
  const f = n => Math.round(n * 10) / 10;
  const R = (x, y, w, h, c, ex = "") => `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" class="${c}" ${ex}/>`;
  const L = (x1, y1, x2, y2, c = "e-ink") => `<line x1="${f(x1)}" y1="${f(y1)}" x2="${f(x2)}" y2="${f(y2)}" class="${c}"/>`;
  const C = (x, y, r, c) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" class="${c}"/>`;
  const PG = (pts, c) => `<polygon points="${pts.map(p => f(p[0]) + "," + f(p[1])).join(" ")}" class="${c}"/>`;
  const PA = (d, c) => `<path d="${d}" class="${c}"/>`;
  const T = (x, y, t, c = "t", a = "middle", s = 11) => `<text x="${f(x)}" y="${f(y)}" font-size="${s}" class="${c}" text-anchor="${a}">${t}</text>`;
  const G = (x, y, a, b, s = 1) => `<g transform="translate(${f(x)} ${f(y)}) rotate(${f(a)}) scale(${s})">${b}</g>`;
  const pic = (label, ...b) => `<svg class="d shot-pic" viewBox="0 0 240 150" role="img" aria-label="${label}">${b.join("")}</svg>`;

  // ---- lines and marks ----
  function arw(x1, y1, x2, y2, c = "blue", h = 9) {
    const [cl, fl] = c === "red" ? ["e-red", "e-redf"] : c === "ink" ? ["e-ink", "e-inkf"] : ["e-blue", "e-bluef"];
    const a = Math.atan2(y2 - y1, x2 - x1), bx = x2 - h * Math.cos(a), by = y2 - h * Math.sin(a), px = -Math.sin(a) * h * .45, py = Math.cos(a) * h * .45;
    return L(x1, y1, bx, by, cl) + PG([[x2, y2], [bx + px, by + py], [bx - px, by - py]], fl);
  }
  // a turning arrow round x,y
  const turn = (x, y, r = 14, cw = true) => {
    const s = cw ? 1 : -1, p = a => [x + s * r * Math.cos(a), y + r * Math.sin(a)], a = p(-2.4), b = p(.9), t = p(1.25);
    return PA(`M${f(a[0])} ${f(a[1])} A${r} ${r} 0 1 ${cw ? 1 : 0} ${f(b[0])} ${f(b[1])}`, "e-blue") + PG([t, [b[0] + 5 * s, b[1] + 2], [b[0] - 4 * s, b[1] - 5]], "e-bluef");
  };
  const dimH = (x1, x2, y, t, up = true, c = "tr") => L(x1, y, x2, y, "e-red") + L(x1, y - 4, x1, y + 4, "e-red") + L(x2, y - 4, x2, y + 4, "e-red") + T((x1 + x2) / 2, up ? y - 5 : y + 13, t, c);
  const dimV = (y1, y2, x, t, right = true, c = "tr") => L(x, y1, x, y2, "e-red") + L(x - 4, y1, x + 4, y1, "e-red") + L(x - 4, y2, x + 4, y2, "e-red") + T(right ? x + 6 : x - 6, (y1 + y2) / 2 + 4, t, c, right ? "start" : "end");
  const ok = (x, y) => C(x, y, 9, "k-ok") + PA(`M${x - 4} ${y} l3 4 l6 -8`, "k-okl");
  const no = (x, y) => C(x, y, 9, "k-no") + PA(`M${x - 4} ${y - 4} l8 8 M${x + 4} ${y - 4} l-8 8`, "k-okl");
  const eye = (x, y) => PA(`M${x - 11} ${y} Q${x} ${y - 10} ${x + 11} ${y} Q${x} ${y + 10} ${x - 11} ${y} Z`, "k-lt") + C(x, y, 3.5, "e-inkf");

  // ---- wood ----
  // a board cut through: chipboard inside, a white face on both sides (dir "h": lying, "v": standing)
  const cut = (x, y, w, h, dir = "h") => R(x, y, w, h, "e-chip") + (dir === "h" ? R(x, y, w, 3, "e-face") + R(x, y + h - 3, w, 3, "e-face") : R(x, y, 3, h, "e-face") + R(x + w - 3, y, 3, h, "e-face"));
  const face = (x, y, w, h, t, c = "e-board") => R(x, y, w, h, c) + (t ? T(x + w / 2, y + h / 2 + 4, t, "ts") : "");
  const scrap = (x, y, w, h, t = "scrap") => R(x, y, w, h, "e-wood") + (t ? T(x + w / 2, y + h / 2 + 4, t, "t", "middle", 10) : "");
  const floor = y => L(4, y, 236, y, "e-floor");
  const hole = (x, y, w, h) => R(x, y, w, h, "e-void");
  const mask = (x, y, w, h, t = "") => R(x, y, w, h, "k-tape") + (t ? T(x + w / 2, y + h / 2 + 4, t, "t", "middle", 10) : "");
  const cross = (x, y, r = 5) => L(x - r, y, x + r, y, "e-red") + L(x, y - r, x, y + r, "e-red");

  // ---- tools ----
  const chuck = y => PG([[-5, y], [5, y], [8, y - 11], [-8, y - 11]], "k-dk");
  function body(y, m = 1) {
    return PG([[m * 9, y - 36], [m * 38, y - 30], [m * 38, y - 17], [m * 9, y - 16]], "k-lt") + R(m > 0 ? 38 : -46, y - 35, 8, 23, "k-mk", 'rx="2"') + R(-10, y - 41, 20, 31, "k-mk", 'rx="6"');
  }
  // drill with a bit. d = bit width, len = bit sticking out, flag = distance of the tape flag from the tip
  function drill(x, y, o = {}) {
    const { a = 0, d = 6, len = 46, flag, m = 1, s = 1 } = o;
    let b = R(-d / 2, -len, d, len, "e-steel");
    for (let q = 5; q < len - 6; q += 7) b += L(-d / 2, -q, d / 2, -q - 4, "k-thin");
    b += PG([[-d / 2, 0], [d / 2, 0], [0, 4]], "e-steel");
    if (flag) b += R(-d / 2 - 2, -flag - 7, d + 4, 7, "k-tape") + PG([[d / 2, -flag - 7], [d / 2 + 13, -flag - 7], [d / 2 + 10, -flag - 3.5], [d / 2 + 13, -flag], [d / 2, -flag]], "k-tape");
    return G(x, y, a, b + chuck(-len) + body(-len, m), s);
  }
  function forstner(x, y, o = {}) {
    const { a = 0, d = 70, len = 40, m = 1, s = 1 } = o;
    return G(x, y, a, R(-3, -len, 6, len - 9, "e-steel") + R(-d / 2, -10, d, 10, "e-steel") + PG([[-2.5, 0], [2.5, 0], [0, 5]], "e-steel") + chuck(-len) + body(-len, m), s);
  }
  function csink(x, y, o = {}) {
    const { a = 0, len = 26, r = 11, m = 1, s = 1 } = o;
    return G(x, y, a, PG([[0, 0], [r, -r], [r, -r - 4], [3, -r - 7], [3, -len], [-3, -len], [-3, -r - 7], [-r, -r - 4], [-r, -r]], "e-steel") + L(0, 0, -4, -r - 3, "k-thin") + chuck(-len) + body(-len, m), s);
  }
  // drill-driver with a driver bit
  function driver(x, y, o = {}) {
    const { a = 0, len = 20, m = 1, s = 1 } = o;
    return G(x, y, a, R(-2.5, -len, 5, len, "k-dk") + chuck(-len) + body(-len, m), s);
  }
  // hand tools
  const sdriver = (x, y, o = {}) => G(x, y, o.a || 0, R(-2, -26, 4, 26, "e-steel") + R(-7, -62, 14, 36, "k-mk", 'rx="5"') + L(-3, -57, -3, -32, "k-thin") + L(3, -57, 3, -32, "k-thin"), o.s || 1);
  const tkey = (x, y, o = {}) => G(x, y, o.a || 0, R(-2.5, -44, 5, 44, "k-dk") + R(-22, -54, 44, 11, "k-mk", 'rx="5"'), o.s || 1);
  const pencil = (x, y, o = {}) => G(x, y, o.a === undefined ? 35 : o.a, PG([[0, 0], [4, -11], [-4, -11]], "e-wood") + PG([[0, 0], [1.4, -4], [-1.4, -4]], "e-inkf") + R(-4, -52, 8, 41, "k-mk"), o.s || 1);
  const nail = (x, y, o = {}) => G(x, y, o.a || 0, R(-1.5, -34, 3, 34, "e-steel") + PG([[-1.5, 0], [1.5, 0], [0, 4]], "e-steel") + R(-6, -37, 12, 3, "e-steel"), o.s || 1);
  const hammer = (x, y, o = {}) => G(x, y, o.a || 0, R(-9, -13, 18, 13, "k-dk", 'rx="2"') + R(9, -11, 58, 8, "e-wood", 'rx="3"') + PG([[-6, -13], [6, -13], [3, -22], [-3, -22]], "k-dk"), o.s || 1);
  const square = (x, y, o = {}) => G(x, y, o.a || 0, R(0, -70, 9, 70, "e-steel") + R(-6, 0, 68, 11, "k-mk", 'rx="1"') + [10, 20, 30, 40, 50, 60].map(q => L(0, -q, 4, -q, "k-thin")).join(""), o.s || 1);
  const tapeM = (x, y, w, t) => R(x, y, w, 10, "k-tape") + Array.from({ length: Math.floor(w / 8) }, (_, i) => L(x + 8 * i + 4, y, x + 8 * i + 4, y + (i % 2 ? 4 : 6), "k-thin")).join("") + R(x + w - 2, y - 11, 26, 24, "k-mk", 'rx="5"') + (t ? T(x + w / 2, y - 6, t, "tr") : "");
  const level = (x, y, w, o = {}) => G(x, y, o.a || 0, R(0, -14, w, 14, "k-mk", 'rx="2"') + R(w / 2 - 15, -12, 30, 10, "e-face", 'rx="5"') + L(w / 2 - 6, -12, w / 2 - 6, -2) + L(w / 2 + 6, -12, w / 2 + 6, -2) + C(w / 2 + (o.off || 0), -7, 3.6, o.off ? "k-no" : "k-ok"));
  // F-clamp: jaws at 0 and gap, bar to the left (or right with m = -1), both along y
  function clamp(x, y, gap, o = {}) {
    const { a = 0, m = 1, reach = 34, s = 1 } = o, X = q => -m * q, r = (x0, y0, w, h, c, e) => R(m > 0 ? -x0 - w : x0, y0, w, h, c, e);
    return G(x, y, a, r(reach - 4, -14, 7, gap + 40, "e-steel") + r(-6, -13, reach + 10, 8, "k-dk", 'rx="2"') + PG([[X(-6), -5], [X(6), -5], [X(4), 0], [X(-4), 0]], "k-dk") +
      r(-2, gap + 4, 4, 14, "e-steel") + r(-7, gap + 8, reach + 14, 7, "k-dk", 'rx="2"') + r(-6, gap, 12, 5, "k-dk") + r(-5, gap + 17, 10, 17, "k-mk", 'rx="4"'), s);
  }
  const iron = (x, y, o = {}) => G(x, y, o.a || 0, PA("M0 0 Q8 -26 44 -28 H74 V0 Z", "k-lt") + PA("M26 -27 Q32 -44 54 -43 H70 V-28", "e-ink") + R(-1, 0, 76, 4, "k-mk"), o.s || 1);
  const jigsaw = (x, y, o = {}) => G(x, y, o.a || 0, PA("M-3 0 H3 V34 L0 38 L-3 34 Z", "e-steel") + [4, 10, 16, 22, 28].map(q => PA(`M3 ${q} l4 4 l-4 0`, "k-thin")).join("") + R(-26, -5, 62, 5, "k-dk") + PA("M-16 -5 V-26 Q-16 -36 -4 -36 H44 Q52 -36 52 -28 V-22 H18 V-5 Z", "k-mk") + PA("M4 -36 Q10 -48 26 -47 H46 V-36", "e-ink"), o.s || 1);
  const csaw = (x, y, o = {}) => G(x, y, o.a || 0, C(0, 0, 30, "e-steel") + C(0, 0, 4, "e-inkf") + PA("M-36 2 A36 36 0 0 1 36 2 Z", "k-mk") + R(-46, 4, 92, 5, "k-dk") + PA("M14 -30 Q28 -50 48 -34 L40 -26 Q30 -36 22 -24 Z", "k-lt"), o.s || 1);
  const sandb = (x, y, o = {}) => G(x, y, o.a || 0, R(-24, -17, 48, 14, "e-wood", 'rx="2"') + R(-25, -3, 50, 3, "e-brick"), o.s || 1);
  const trimmer = (x, y, o = {}) => G(x, y, o.a || 0, R(-7, -40, 14, 80, "k-mk", 'rx="4"') + R(-7, -6, 26, 12, "k-lt", 'rx="2"') + PG([[17, -6], [24, -6], [17, 0]], "e-steel"), o.s || 1);
  const vac = (x, y, o = {}) => G(x, y, o.a || 0, PG([[-14, 0], [14, 0], [6, -16], [-6, -16]], "k-dk") + R(-5, -50, 10, 36, "k-lt"), o.s || 1);
  const torch = (x, y, o = {}) => G(x, y, o.a || 0, PG([[-22, 46], [22, 46], [7, 0], [-7, 0]], "k-beam") + PG([[-8, 0], [8, 0], [5, -10], [-5, -10]], "k-dk") + R(-5, -36, 10, 26, "k-mk", 'rx="3"'), o.s || 1);
  // a person, feet at x,y. arms: "up" lifts, "fwd" reaches right (m = -1: left)
  function man(x, y, o = {}) {
    const { m = 1, s = 1 } = o;
    return G(x, y, 0, C(0, -62, 8, "e-inkf") + PA(`M0 -53 V-26 L-9 0 M0 -26 L9 0 M0 -46 L${m * 14} -38 L${m * 27} -42 M0 -46 L${m * 13} -32 L${m * 27} -34`, "k-body"), s);
  }

  // ---- fasteners, tip at 0,0, head up ----
  function thread(w, y0, y1, st = 5) { let b = ""; for (let q = y0; q > y1; q -= st) b += L(-w / 2, q, w / 2, q - st * .8, "k-thin"); return b; }
  // confirmat 7 × 40: drawn at k px per mm
  const conf = (x, y, o = {}) => { const k = o.k || 2.2, l = 40 * k; return G(x, y, o.a || 0, PG([[-2.5 * k, -4], [2.5 * k, -4], [0, 0]], "e-steel") + R(-2.5 * k, -l + 8 * k, 5 * k, l - 8 * k - 4, "e-steel") + thread(6.4 * k, -4, -l + 13 * k) + R(-3.5 * k, -l + 2 * k, 7 * k, 7 * k, "e-steel") + PG([[-5 * k, -l], [5 * k, -l], [3.5 * k, -l + 3 * k], [-3.5 * k, -l + 3 * k]], "e-steel")); };
  const screw = (x, y, len, o = {}) => { const k = o.k || 2.2, l = len * k, w = 4 * k * .8; return G(x, y, o.a || 0, PG([[-w / 2, -5], [w / 2, -5], [0, 0]], "e-steel") + R(-w / 2, -l, w, l - 5, "e-steel") + thread(w * 1.25, -5, -l * .4) + PG([[-3.8 * k, -l], [3.8 * k, -l], [w / 2, -l + 3 * k], [-w / 2, -l + 3 * k]], "e-steel")); };
  // corner bracket (40 × 40), hinge seen from the side, leg
  const bracket = (x, y, a = 0, s = 1) => G(x, y, a, PA("M0 0 V-40 H4 V-4 H40 V0 Z", "e-steel"), s);
  const leg = (x, y, h = 60) => R(x - 16, y, 32, 5, "k-dk") + R(x - 8, y + 5, 16, h - 13, "k-lt") + L(x - 8, y + h - 22, x + 8, y + h - 24, "k-thin") + L(x - 8, y + h - 17, x + 8, y + h - 19, "k-thin") + R(x - 14, y + h - 8, 28, 8, "k-dk", 'rx="2"');

  return { f, R, L, C, PG, PA, T, G, pic, arw, turn, dimH, dimV, ok, no, eye, cut, face, scrap, floor, hole, mask, cross, drill, forstner, csink, driver, sdriver, tkey, pencil, nail, hammer, square, tapeM, level, clamp, iron, jigsaw, csaw, sandb, trimmer, vac, torch, man, conf, screw, bracket, leg };
})();
