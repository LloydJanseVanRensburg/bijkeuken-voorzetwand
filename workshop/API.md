# Driving the Workshop (for Claude, other AIs, or the browser console)

There are three ways to work on a design without clicking:

1. **Edit a file.** Designs kept on the site are `designs/<id>.workshop.json`, listed in `designs/index.js`. Open one with `workshop.html?d=<id>`. When the file is newer than the copy in the browser (its `updated` is a bigger number), the file wins. So after editing a file, set `updated` to the current time in milliseconds (`Date.now()`). When Lloyd changed it in the browser, his copy wins until he uses **File → Load the site version**.
2. **Paste text.** **File → Copy for Claude** copies a plain summary plus the design as JSON. In a chat, change the JSON and send it back whole. He pastes it into **File → Paste or edit the text… → Apply**, and Ctrl+Z undoes that.
3. **Call the page.** In the browser (the preview pane, or the console) `window.workshop` has the functions below. Every change is one undo step, is saved in the browser, and returns the new summary, so you see the result straight away.

## The design (format `workshop/1`)

All sizes are in millimetres. Coordinates are room coordinates:

- **x** runs along the back wall, from the left wall.
- **y** runs up from the floor.
- **z** runs out from the back wall.

Every item is an axis-aligned box. Its `pos` is the corner nearest the left wall, the floor and the back wall.

```js
{
  format: "workshop/1", id, name, updated,          // updated: ms since 1970, newest wins
  source,                                           // "designs/<id>.workshop.json" when it came from the site
  room: { w, d, h, slope: "none" | "x" | "z", h1,   // w along the back wall, d deep; ceiling h, sloping to h1 at the far end
          walls: { back, left, right, front },      // true = there's a wall
          surface: { back: "osb", … },              // finish per wall: plaster (default), osb, brick, wood
          features: [ … ] },                        // windows, doors, recesses, build-outs: see "The room's walls"
  stock: [{ id, name, kind: "sheet" | "timber", t, w, l, color, note, price, saw }],   // saw: false = cut at home, left off the saw's list
  items: [
    { id, kind: "piece", name, note, stock, dims: [L, W, T], axes: [axis of L, axis of W, axis of T], pos: [x, y, z],
      tape, cutDims: [L, W], up },                                // optional: taped edges, cut bigger to scribe, face up when lying flat
    { id, kind: "box",  name, size: [x, y, z], pos, from },      // something in the way: a machine, a cupboard (from: the step it appears in)
    { id, kind: "pipe", name, axis: 0 | 1 | 2, dia, len, pos }   // axis 0 = along x, 1 = up, 2 = out
  ],
  steps: [{ id, title, text, pieces: [item ids], play }],  // text: one instruction per line; play: see "The 3D walkthrough"
  hardware: [{ id, type, … }],                       // hinges, joints, shelf pins, handles, brackets, legs, …: see below
  cut: { kerf, trim, rotate },                        // saw cut, edge trim, may pieces turn on the sheet
  play                                                // optional extras for the 3D walkthrough: see below
}
```

## The room's walls

`room.features` are things in or on a wall, drawn by `workshop/room.js` in both the Workshop (Room tab, "In the walls") and the 3D build page:

```js
{ id, name, wall: "back" | "left" | "right" | "front", kind: "window" | "door" | "recess" | "buildout",
  a: [from, to],        // along the wall: back and front walls from the left wall (x), left and right walls from the back wall (z)
  y: [bottom, top],     // up from the floor (a window's bottom is its sill height)
  depth,                // into the wall (window, door, recess) or out into the room (build-out)
  sill: { out, t, over },   // window: sill board under the opening, `out` into the room, `t` thick, `over` past each side
  glass,                // window: how far back the glass sits (default halfway)
  open,                 // door: an open doorway, no door leaf
  back, c,              // recess: finish at the back; any: finish of the reveals (plaster, osb, brick, wood)
  note, guess }         // guess: true shows a GUESS tag until it's measured
```

- A **recess** is a wall further back, like the open bay behind a voorzetwand. Things may stand in it (pipes, a hatch at negative z); anywhere else past a wall is flagged.
- A **build-out** is a wall further forward, like a boxed-in pipe or a chimney breast. Like a window sill, it's solid: a piece that runs into it is flagged.
- In the console: `addFeature({...})`, `updateFeature(idOrName, patch)`, `removeFeature(idOrName)`, or `room({ features })`.

How `dims` and `axes` work for a piece:

- `dims` are how the piece is cut: length, width and thickness, with the thickness taken from the stock.
- `axes` say which room axis each of those lies along.

For example, a side panel standing up against the back wall, 2300 tall and 610 deep, is `dims: [2300, 610, 18], axes: [1, 2, 0]`. That puts its length up (y), its width out (z) and its thickness along the wall (x). Its size in the room is then x 18, y 2300, z 610.

`cutDims` is for a piece that's cut bigger than it ends up and scribed to fit on site, like a strip against a sloping ceiling: `dims` is its finished size (what the 3D view and the drilling use), `cutDims` the size on the cut sheet.

It's easier to give a size in room axes and let the page work out `dims` and `axes`: `add({ stock, size: [18, 2300, 610], pos })`. The side that matches the stock's thickness becomes T. For timber, the side matching the stock's width becomes W.

## Hardware and drilling

Hardware is stored as **rules**. `workshop/hardware.js` works out every hole and fitting from where the boards are now, so moving or resizing a board moves its holes too. A rule only needs the fields that differ from the defaults.

| Rule | Fields (defaults) | What it makes |
|---|---|---|
| `hinge` | `door`, `side`, `count` (0 = by door height: 2 up to 1000, 3 to 1600, 4 to 2200), `ends` 100, `cupIn` 22.5, `plateBack` 37 | Ø35 × 13 cups in the door's back face; 2 pilot holes per plate on the side, 37 back from its front edge, 32 apart; the hinge drawn in 3D |
| `joint` | `a`, `b` (either order), `count` (0 = by length), `ends` 50, `gap` 300 (at most apart), `len` 50 (screw length: 7 × len) | Confirmats through the face of one board into the edge of the other: Ø7 through the face, Ø5 × (len − 5) into the edge |
| `pins` | `piece`, `face` "+" or "−" (the side of its thickness axis), `from` (first hole from the board's bottom end; 0 = centred), `count` 12, `pitch` 32, `rows` [37] (mm from the front edge), `d` 5, `depth` 10 | Shelf-pin holes |
| `handle` | `door`, `edge` left/right/top/bottom, `in` 40, `from` (first hole from the door's bottom or left end; 0 = centred), `c2c` 160 | Two Ø5 holes through the door, and the handle |
| `hole` | `piece`, `off` [x, y, z] from the piece's `pos`, `dir` ("+z" = drilled towards +z), `d`, `depth` | Any single hole |
| `bracket` | `a`, `faceA` (e.g. "-x": the face of A looking towards −x), `b` (a piece, or "wall:back", "wall:left", "wall:right", "floor"), `faceB` (not needed for a wall), `at` (positions along the corner from the left, bottom or front) or `count` 2 + `ends` 100 | Small steel corner brackets in the inside corner between the two faces |
| `legs` | `pieces` (the boards whose undersides sit on the legs, all at the same height), `x` (from the group's left), `z` (rows from its front; default 80 and depth − 80) | Plates, adjustable legs and feet down to the floor |
| `clips` | `piece` (the plinth), `legs` (a legs rule id; default the first) | A clip on the back of the plinth at each leg of the nearest row |
| `fitting` | `piece` (or none: room coordinates), `items` (3D page items, see below, measured from the piece's `pos`), `buy` (shopping-list name), `qty` (default one per item), `until` (step id it comes off again) | Anything else: cover caps, shelf pins, grilles, screws, a temporary bracing plate |

**When it happens on the 3D page.** Every hole and fitting has a stage: `drill` (holes), `plate` (hinge plates and their pilots), `door` (hinge cups and arms), `fit` (everything else that's fitted), `legs` (the legs themselves). A rule's `step: "<step id>"` sets all of them; `steps: { drill: "s-6" }` sets one stage. Without either, it shows from the step its board goes in. A joint's `mark` is the step its centres are pencilled. The fridge cupboard uses all of these.

**Edge tape** lives on the piece: `tape: ["W+", "L-"]`. `W±` are the two long edges (the ends of the width axis) and `L±` the two ends. Set it with `update(name, { tape: [...] })` or the checkboxes on the Piece tab. The Cuts tab adds up the metres per tape width (board thickness + 4).

**Cuts.** `workshop/cutting.js` packs the pieces (guillotine cuts on sheets, first fit on planks) and keeps every saw cut, so the Cuts tab lists the order to saw each sheet in: each cut runs right across the part being cut, at a distance from its left or top edge. `node tests/run.mjs` checks the cutting on thousands of random layouts (every piece at its exact size, a saw cut between any two, nothing off the sheet, the cuts end in exactly the drawn pieces) and the fridge cupboard against its written plan. `cutsheet.html?d=<id>` prints the same plan for the saw desk (layouts, saw order, a pieces checklist), from the same functions.

On a board, positions are measured from the left, from the bottom, and from the front edge. The Cuts tab draws a drilling sheet for every board with holes and adds up the hardware to buy. It also flags two holes that run into each other, such as a confirmat from each face of a board at the same spot.

## `window.workshop`

**Reading:**

| Call | What it gives |
|---|---|
| `describe()` | Plain-text summary: the room, every piece with its size and position, the steps, any problems and what to buy |
| `get()` | A copy of the whole design |
| `list()` | Every item: id, name, kind, note, stock, dims, size in room axes, pos |
| `find(nameOrId)` | One item |
| `issues()` | `[{ name, problems }]`: overlaps, through a wall, the floor or the ceiling, too long or wide for the stock |
| `cutList()` | Per wood: what to buy, the pieces grouped by cut size (`scribeTo` when cut bigger), and per sheet the layout and the saw order |
| `hardware()` | The rules, the hardware to buy, the number of holes, problems |
| `drilling(nameOrId)` | The drilling list for one board, as text |

**Changing** (each call is one undo step):

| Call | What it does |
|---|---|
| `add(item, …)` | Add one or more items. A piece needs `stock` plus either `size` (room axes) or `dims` (+ optional `axes`) |
| `update(nameOrId, patch)` | Change fields, e.g. `{ name }`, `{ pos }`, `{ size }`, `{ stock }`, `{ note }` |
| `move(nameOrId, [x, y, z])` | Put it somewhere else |
| `remove(nameOrId, …)` | Delete items (and take them out of their steps) |
| `room(patch)` | e.g. `{ w: 3200, slope: "z", h1: 900 }` |
| `addStock(stock, …)` | Add a wood or change one with the same id |
| `setSteps([{ title, text, pieces: [names] }])` | Replace the build order |
| `addHardware(rule, …)` | Add hardware rules; pieces by name or id, e.g. `{ type: "hinge", door: "D1", side: "S1" }` |
| `autoHardware(type, name)` | Work the rule out the way the Piece tab's buttons do: `"hinge"` finds the board a door hangs on, `"joint"` joins a board to every board it meets face to edge (not doors), `"pins"` picks the inside face, `"handle"` goes opposite the hinges, `"bracket"` puts brackets in every corner where another board butts into this one (under a shelf when there's a choice), `"wall"` adds brackets from an upright board to the back wall, `"legs"` puts legs under this board and the boards level with it, `"clips"` puts clips on a plinth |
| `updateHardware(id, patch)`, `removeHardware(id, …)` | Change or remove rules |
| `set(design)` | Replace the whole design |
| `undo()`, `redo()` | Step back or forward |

**Looking:**

| Call | What it does |
|---|---|
| `select(nameOrId)` | Select an item, or `null` for nothing |
| `view(kind)` | `"3d"`, `"front"`, `"top"`, `"side"` or `"sel"` |
| `tab(name)` | `"room"`, `"wood"`, `"piece"`, `"cuts"`, `"steps"` or `"file"` |
| `step(k)` | Preview step `k` (counting from 0) on the Steps tab |
| `openSite(id, force)` | Open `designs/<id>.workshop.json` |

Example: a shelf across the fridge cupboard's storage column, 400 up from the bottom.

```js
workshop.add({ name: "L3", note: "Loose shelf · low", stock: "spaan-wit-18", size: [574, 18, 590], pos: [69, 518, 10] })
workshop.issues()   // [] if it fits
```

## The 3D walkthrough (`play`)

`builder.html?d=<id>` plays a site design and `builder.html?w=<id>` one from this browser (a newer browser copy of a site design wins there too). `workshop/to-project.js` turns the design into steps: each Workshop step's pieces fly in, its text lines become the instructions (`**word**` is bold; a line starting `Check:` or `Careful:` becomes the check or the warning), and the hardware appears in its stage's step.

A design can add what only the walkthrough needs. Everything is in millimetres and room coordinates; a box is `[x0, x1, y0, y1, z0, z1]`.

```js
play: {
  place, guide, plan,          // subtitle, links to the written guide and the plan
  storeKey,                    // localStorage key for the "done" ticks (shared with a written guide)
  tapeStep,                    // step where edge tape appears
  layout: { origin: [x, z], width, gap },   // where loose parts lie flat on the floor
  person: [x, z],              // where the 1.80 m person stands
  poses: { pivot: [x, y, z], <name>: { rot, at: [dx, dy, dz] } },
    // carcass poses: rot = degrees about the x axis through pivot, then moved by at
  phases: { A: "…" },
  walls: [{ name, plane: "x"|"z", at, span, c }], ceiling: { y, span, label }   // instead of the room's own
}
steps[i].play: {
  phase, sub, parts: [],       // phase letter, the line under the title, the chips (tools, materials)
  pose, duration,              // carcass pose from this step on, and how long the move takes (ms)
  flip: { id: "x-" },          // turn a loose part over for this step
  view: [x, y, z], focus: [ids] | focusBox: box,   // camera direction and what to frame
  dims: [{ a, b, off, on, text }],                 // dimension lines (on: part id)
  note: [[x, y, z, "text"]], arcs: [{ x, c: [y, z], r, a: [deg0, deg1], text, bad }],
  ceiling: true                // switch the ceiling on from this step
}
```

`pose` carries forward until a later step sets another, and `ceiling` stays on once switched on. Everything else is for that step only. A piece's `up` says which face points up when it lies flat before it's used. Dimension lines and notes are in room coordinates, so move them too if you move the pieces they measure.

Fitting items (for the `fitting` rule) use the 3D page's types: box `{ b, c }`, cyl `{ at, dir, r, len, c }`, cap `{ at, dir }`, pin `{ at, dir }`, with `tip` for the hover text; `dir` is "+x", "-y", … and `c` is steel, dark, timber, fix or white.

In the 3D page's console, `builder.go(7)` jumps to step 7, and `builder.parts`, `builder.items` and `builder.camera` are there to poke at.

## From the design to the other pages

- **Steps tab → Open in 3D build** plays the design on `builder.html?w=<id>`.
- To keep a design on the site, save it as `designs/<id>.workshop.json` and add a line to `designs/index.js`. It then shows on the 3D build page's Project menu (`builder.html?d=<id>`) and in the Workshop's File tab.
- After changing a design file, run `node tests/run.mjs`.
