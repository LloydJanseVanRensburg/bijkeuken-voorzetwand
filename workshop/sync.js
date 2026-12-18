// Sync: designs kept in a private GitHub repo of your own, so every browser (and the live site) opens the same
// copy. The site's repo is public; a private design never goes there. Each browser needs the repo's name and a
// GitHub token (fine-grained, Contents read and write, for that one repo), kept in this browser only.
// A design is at designs/<id>.workshop.json in that repo, the same path as in the site's folder.
const KEY = "workshop:sync", API = "https://api.github.com";

export function syncConf() { try { const c = JSON.parse(localStorage.getItem(KEY) || "null"); return c?.repo && c?.token ? c : null; } catch { return null; } }
export function setSyncConf(c) { if (c) localStorage.setItem(KEY, JSON.stringify(c)); else localStorage.removeItem(KEY); }

const path = id => `designs/${id.split("/").map(encodeURIComponent).join("/")}.workshop.json`;
const sha = new Map();          // id → the blob it last had in the repo (needed to save over it)
async function gh(c, url, opt = {}) {
  const r = await fetch(API + url, { cache: "no-store", ...opt,
    headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${c.token}`, "X-GitHub-Api-Version": "2022-11-28", ...(opt.headers || {}) } });
  if (r.status === 401) throw new Error("GitHub doesn't accept the token (expired or mistyped?)");
  if (r.status === 403 && r.headers.get("x-ratelimit-remaining") === "0") throw new Error("GitHub's limit for this hour is used up: try again later");
  return r;
}
const fromB64 = s => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/\s/g, "")), ch => ch.charCodeAt(0)));
function toB64(text) {
  const b = new TextEncoder().encode(text); let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

// can we reach the repo with this token? → the repo's details, or throws with a plain reason
export async function checkRepo(c) {
  const r = await gh(c, `/repos/${c.repo}`);
  if (r.status === 404) throw new Error(`can't see ${c.repo}: check the name, and that the token is for that repo`);
  if (!r.ok) throw new Error(`GitHub said ${r.status}`);
  const j = await r.json();
  if (!j.private) throw new Error(`${c.repo} is public: use a private repo, or everyone can read your designs`);
  if (j.permissions && !j.permissions.push) throw new Error("the token can read but not write: give it Contents read and write");
  return j;
}

// the designs in the repo: [{ id }]
export async function cloudList(c = syncConf()) {
  if (!c) return [];
  const r = await gh(c, `/repos/${c.repo}/git/trees/HEAD?recursive=1`);
  if (r.status === 404 || r.status === 409) return [];          // (409: a repo with nothing in it yet)
  if (!r.ok) throw new Error(`GitHub said ${r.status}`);
  return (await r.json()).tree.filter(t => t.type === "blob" && /^designs\/.+\.workshop\.json$/.test(t.path))
    .map(t => { const id = decodeURIComponent(t.path.slice(8, -14)); sha.set(id, t.sha); return { id }; });
}

// one design from the repo, or null if it isn't there
export async function fetchCloud(id, c = syncConf()) {
  if (!c) return null;
  const r = await gh(c, `/repos/${c.repo}/contents/${path(id)}`);
  if (r.status === 404) { sha.delete(id); return null; }
  if (!r.ok) throw new Error(`GitHub said ${r.status}`);
  const j = await r.json(); sha.set(id, j.sha);
  let text = j.content && j.encoding === "base64" ? fromB64(j.content) : null;
  if (text === null) {        // over 1 MB GitHub leaves the content out: ask for it raw
    const raw = await gh(c, `/repos/${c.repo}/contents/${path(id)}`, { headers: { Accept: "application/vnd.github.raw+json" } });
    text = await raw.text();
  }
  const d = JSON.parse(text); d.id = id;
  return d;
}

// save a design to the repo. Doesn't save over a newer copy from another browser: returns { newer } with it instead.
export async function pushCloud(d, c = syncConf()) {
  if (!c) return {};
  const put = async () => {
    const out = { ...d }; delete out.source;
    return gh(c, `/repos/${c.repo}/contents/${path(d.id)}`, { method: "PUT", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: `${d.name || d.id}: saved from the Workshop`, content: toB64(JSON.stringify(out, null, 1) + "\n"), ...(sha.has(d.id) ? { sha: sha.get(d.id) } : {}) }) });
  };
  let r = await put();
  if (r.status === 409 || r.status === 422) {
    // someone saved in between (or we never saw it): look at what's there now
    const there = await fetchCloud(d.id, c);
    if (there && (there.updated || 0) > (d.updated || 0)) return { newer: there };
    r = await put();
  }
  if (!r.ok) throw new Error(`GitHub said ${r.status}`);
  sha.set(d.id, (await r.json()).content.sha);
  return { saved: true };
}
