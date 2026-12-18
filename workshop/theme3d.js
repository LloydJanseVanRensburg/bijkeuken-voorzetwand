// Light and dark for the 3D views (Workshop and 3D build). theme.js says which one is on; when it changes, every
// colour in the scene that came from the old palette becomes that key's colour in the new one, so nothing has to be
// rebuilt. A material with userData.col uses that key (for two keys that share a colour in one palette).
export const isDark = () => window.klusTheme ? window.klusTheme.isDark() : matchMedia("(prefers-color-scheme: dark)").matches;

export function recolour(roots, from, to, extra = []) {
  const map = new Map();
  Object.keys(from).forEach(k => { if (typeof from[k] === "number" && typeof to[k] === "number" && !map.has(from[k])) map.set(from[k], to[k]); });
  const fix = (c, key) => {
    if (!c) return;
    if (key && to[key] != null) c.setHex(to[key]);
    else if (map.has(c.getHex())) c.setHex(map.get(c.getHex()));
  };
  const seen = new Set();
  const mat = m => { if (!m || seen.has(m)) return; seen.add(m); fix(m.color, m.userData?.col); };
  [].concat(roots).forEach(r => r.traverse(o => {
    [].concat(o.material || []).forEach(mat);
    if (o.isLight) { fix(o.color); fix(o.groundColor); }
  }));
  extra.forEach(mat);
}

// call fn(dark) whenever the page switches between light and dark
export const onTheme = fn => addEventListener("themechange", e => fn(e.detail.dark));
