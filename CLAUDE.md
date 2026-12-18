# Klusboek: home projects

A static site (GitHub Pages, repo `bijkeuken-voorzetwand`) for Lloyd's DIY home projects. The home page lists the projects and the two tools (the Workshop and the 3D build page). The first project is the bijkeuken (`bijkeuken.html`): Part 1 the insulated stud wall (voorzetwand), Part 2 the laundry corner (fridge cupboard, worktop, wall strips). See README.md for the page list.

## How the site is built
- Plain HTML, CSS and JavaScript. No build step, no package manager. The only library is three.js in `vendor/` for the 3D model in `model.js`. Don't add dependencies or load scripts from other servers (Google Fonts is the one exception).
- Each page carries its own styles and the shared menu (between `<!--nav-->` and `<!--/nav-->`): Projects, Workshop, 3D build, plus a row of the project's pages on a project's pages. Keep it the same on every page; a new project gets a card on the home page and its own row. The menu ends with the sun/moon switch: every page loads `theme.js` in `<head>` and gives its dark colours both as `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {…} }` and as `:root[data-theme="dark"] {…}`.
- Preview locally with the `site` entry in `.claude/launch.json` (serves the folder on port 8000).

## Content conventions
- Written in plain English, with Dutch product and trade words where that's what's on the shelf (OSB, voorzetwand, spaanplaat, klusjesman).
- All sizes in millimetres. Materials are bought and cut at Hornbach NL, so cut lists are written as Hornbach cut sheets.
- Keep the plans lean: only what was actually built or is actually planned. Remove options that weren't chosen.
- The OSB is painted as the finished wall; there is no gips layer.
- When a size is a guess, mark it clearly as a guess on the page until it's measured.

## Workshop and 3D build
- Every build is a Workshop design: `designs/<id>.workshop.json` (format `workshop/1`, listed in `designs/index.js`). It is the only copy of that build: the Workshop edits it (`workshop.html?d=<id>`) and the 3D build page plays it (`builder.html?d=<id>`). Don't copy the tools for a new project; add a design.
- Designs are 1:1: millimetres, room coordinates (x along the wall, y up, z out from the wall face), every piece placed where it ends up. Keep their numbers identical to the written plan and cut list for that project.
- A design holds `room` (a floor plan of any shape, `plan: [{x, z, name, c, hide}]`, and `features`: windows, doors, recesses and build-outs on a wall number, drawn by `workshop/room.js`), optionally `levels` and more `rooms` for a whole house (`workshop/house.js`; `void` rooms are stairwells, `outdoor` rooms gardens), `stock` (with `price`), `items` (pieces `{kind: "piece", stock, dims: [L, W, T], axes, pos}` with optional `note`, `tape`, `cutDims` for a piece cut bigger and scribed, `up`; obstacles `box`/`pipe`; `furniture` from `workshop/furniture.js`), `steps [{id, title, text, pieces, play}]`, `hardware []` rules (hinge, joint, pins, handle, hole, bracket, legs, clips, fitting) that `workshop/hardware.js` turns into holes and fittings, `cut {kerf, trim, rotate}`, and `play` (extras for the 3D walkthrough). All of it is in `workshop/API.md`; read it before designing or changing a build.
- `workshop/cutting.js` packs the cut sheets and keeps the saw order. Cuts must be exact: run `node tests/run.mjs` after changing the cutting, the hardware, the converter or a design. It checks thousands of random layouts and the fridge cupboard against `cupboard.html`.
- Lloyd's own house is a private design: `designs/private/our-house.workshop.json`, left out of git on purpose (the site is public). Never commit it or copy its layout into a site design. Its synced copy lives in Lloyd's private repo `klusboek-private` (`workshop/sync.js`, the File tab → Sync): that copy is the newest; the file on disk may be older. The only other server the site talks to is that GitHub API, and only once a browser is connected.
- When editing a design file, set `updated` to the current time in ms so it wins over Lloyd's browser copy. In the preview pane, `window.workshop` (`describe()`, `issues()`, `cutList()`, `add`, `update`, `remove`, `setSteps`…) changes the open design live; check `issues()` after every change.
