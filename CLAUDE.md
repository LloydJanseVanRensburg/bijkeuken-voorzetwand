# Bijkeuken build journal

A static site (GitHub Pages, repo `bijkeuken-voorzetwand`) documenting a DIY build in the bijkeuken: Part 1 the insulated stud wall (voorzetwand), Part 2 the laundry corner (fridge cupboard, worktop, wall strips). See README.md for the page list.

## How the site is built
- Plain HTML, CSS and JavaScript. No build step, no package manager. The only library is three.js in `vendor/` for the 3D model in `model.js`. Don't add dependencies or load scripts from other servers (Google Fonts is the one exception).
- Each page carries its own styles and the shared menu. Keep the menu the same on every page.
- Preview locally with the `site` entry in `.claude/launch.json` (serves the folder on port 8000).

## Content conventions
- Written in plain English, with Dutch product and trade words where that's what's on the shelf (OSB, voorzetwand, spaanplaat, klusjesman).
- All sizes in millimetres. Materials are bought and cut at Hornbach NL, so cut lists are written as Hornbach cut sheets.
- Keep the plans lean: only what was actually built or is actually planned. Remove options that weren't chosen.
- The OSB is painted as the finished wall; there is no gips layer.
- When a size is a guess, mark it clearly as a guess on the page until it's measured.

## 3D build tool
- `builder.html` is meant for every future home project, not just the bijkeuken. Each build is a data file in `projects/` (format in `projects/README.md`), registered in `projects/index.js`. Add new builds as project files; don't copy the tool.
- Project files are 1:1: millimetres, room coordinates (x along the wall, y up, z out from the wall face), every part placed where it ends up when finished. Keep their numbers identical to the written plan and cut list for that project.
- `workshop.html` is the free-design page (room and boards, a cut list with sheet layouts, and a build order). `builder.html?w=<design id>` plays a Workshop design from this browser, converted by `workshop/to-project.js`, which also writes it out as a `projects/` file to keep on the site. Its designs are `.workshop.json` files (`format: "workshop/1"`): `room {w, d, h, slope, h1, walls}`, `stock []`, `items []` where a piece is `{kind: "piece", stock, dims: [L, W, T], axes: [axis of L, W, T], pos: [x, y, z]}` (pos = corner nearest the left wall, floor and back wall), and obstacles are `kind: "box"` or `"pipe"`. a piece may have a `note` (what it is), `hardware []` holds hinge/joint/pins/handle/hole/bracket/legs/clips rules, `tape` on a piece lists its taped edges, that `workshop/hardware.js` turns into holes (see `workshop/API.md`), `steps [{id, title, text, pieces: [piece ids]}]` is the build order and `cut {kerf, trim, rotate}` holds the saw settings and a stock item may have a `price`.
- To help Lloyd design or change a build, work on a Workshop design: read `workshop/API.md`. Designs kept on the site are `designs/<id>.workshop.json` (listed in `designs/index.js`); when editing one, set `updated` to the current time in ms so it wins over his browser copy. In the preview pane, `window.workshop` (`describe()`, `issues()`, `cutList()`, `add`, `update`, `remove`, `setSteps`…) changes the open design live; check `issues()` after every change.
- `designs/fridge-cupboard.workshop.json` is generated from `projects/fridge-cupboard.js` by `node workshop/from-project.js fridge-cupboard`. Re-run it after changing the project file.
