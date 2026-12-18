// Where designs come from, for every page: the site's designs/<id>.workshop.json, and the copies kept in this
// browser by the Workshop (localStorage "workshop:designs"). For a site design the newer of the two wins, so a
// change made in the Workshop shows on the 3D build page and the cut sheet, and a file Claude changed shows too.
import { normalizeRoom } from "./room.js";
import { syncConf, fetchCloud } from "./sync.js";

const KEY = "workshop:designs", CUR = "workshop:current";
const uid = () => Math.random().toString(36).slice(2, 9);

export const browserDesigns = () => { try { return JSON.parse(localStorage.getItem(KEY) || "{}"); } catch { return {}; } };
export function saveDesign(d) {
  const a = browserDesigns(); a[d.id] = d;
  localStorage.setItem(KEY, JSON.stringify(a));
  localStorage.setItem(CUR, d.id);
}
export function dropDesign(id) { const a = browserDesigns(); delete a[id]; localStorage.setItem(KEY, JSON.stringify(a)); }
export const currentId = () => localStorage.getItem(CUR);

// a design as every page expects it: lists present, ids on items, and a room with a floor plan
export function upgrade(d) {
  if (!d || d.format !== "workshop/1" || !d.room || !Array.isArray(d.items)) throw new Error("not a workshop design (format workshop/1)");
  d.stock = d.stock || []; d.steps = d.steps || []; d.hardware = d.hardware || [];
  d.items.forEach(it => { if (!it.id) it.id = uid(); });
  normalizeRoom(d.room);
  if (Array.isArray(d.rooms)) { d.rooms = d.rooms.filter(r => r && typeof r === "object"); d.rooms.forEach(normalizeRoom); }
  else delete d.rooms;
  return d;
}

export async function fetchSite(id) {
  // "private/<name>": a design kept in designs/private/, which git leaves out (it's on this computer only)
  const r = await fetch(`designs/${id.split("/").map(encodeURIComponent).join("/")}.workshop.json`, { cache: "no-cache" });
  if (!r.ok) throw new Error(`designs/${id}.workshop.json: ${r.status}`);
  const d = upgrade(await r.json());
  d.id = id; d.source = `designs/${id}.workshop.json`;
  return d;
}

// The newest of the site's file and the synced copy (see sync.js), either of which may be missing (a private design
// has no file on the live site). → { D, from: "site" | "sync" }, or throws if neither is there.
export async function fetchBest(id) {
  const [file, cloud] = await Promise.all([
    fetchSite(id).catch(e => ({ err: e })),
    syncConf() ? fetchCloud(id).catch(() => null) : null
  ]);
  const site = file.err ? null : file;
  if (cloud && (!site || (cloud.updated || 0) > (site.updated || 0))) { const D = upgrade(cloud); if (site) D.source = site.source; return { D, from: "sync" }; }
  if (site) return { D: site, from: "site" };
  throw file.err;
}

// ?w=<id>: a design that only lives in this browser (or is synced). ?d=<id>: a site design, or your newer copy of it.
// Returns { D, yours } (yours: the browser copy won).
export async function openDesign({ w, d }) {
  const mine = browserDesigns();
  if (w) {
    const cloud = syncConf() ? await fetchCloud(w).catch(() => null) : null;
    if (cloud && (cloud.updated || 0) > (mine[w]?.updated || 0)) return { D: upgrade(cloud), yours: true };
    if (!mine[w]) throw new Error("that design isn't in this browser");
    return { D: upgrade(mine[w]), yours: true };
  }
  const { D: file } = await fetchBest(d), copy = mine[d];
  const yours = !!(copy && (copy.updated || 0) > (file.updated || 0));
  return { D: yours ? upgrade(copy) : file, yours };
}
