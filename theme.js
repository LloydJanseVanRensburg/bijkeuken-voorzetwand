// Light and dark mode for every page. It follows the computer until you press the sun/moon switch in the menu;
// switching back to what the computer uses makes it follow the computer again. Loaded in <head>, so a page never
// flashes the wrong colours. Pages style dark mode with :root[data-theme="dark"] and, for "follow the computer",
// @media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }. Scripts listen for "themechange".
(() => {
  const KEY = "klusboek:theme", root = document.documentElement, mq = matchMedia("(prefers-color-scheme: dark)");
  const saved = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
  const apply = () => { const s = saved(); if (s === "light" || s === "dark") root.dataset.theme = s; else delete root.dataset.theme; };
  const isDark = () => (root.dataset.theme || (mq.matches ? "dark" : "light")) === "dark";
  const paint = () => document.querySelectorAll(".sn-theme").forEach(b => {
    const d = isDark();
    b.setAttribute("aria-label", d ? "Switch to light mode" : "Switch to dark mode");
    b.title = `${d ? "Light mode" : "Dark mode"}${saved() ? "" : " (now following your computer)"}`;
  });
  let last;
  const changed = () => {
    paint();
    const d = isDark();
    if (d !== last) { last = d; dispatchEvent(new CustomEvent("themechange", { detail: { dark: d } })); }
  };
  function set(t) {
    // picking what the computer already uses means: follow the computer again
    try { if (t === (mq.matches ? "dark" : "light")) localStorage.removeItem(KEY); else localStorage.setItem(KEY, t); } catch {}
    apply(); changed();
  }
  apply(); last = isDark();
  window.klusTheme = { isDark, set, toggle: () => set(isDark() ? "light" : "dark") };
  mq.addEventListener("change", changed);
  addEventListener("storage", e => { if (e.key === KEY) { apply(); changed(); } });   // switched in another tab
  document.addEventListener("click", e => { if (e.target.closest?.(".sn-theme")) window.klusTheme.toggle(); });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", paint); else paint();
})();
