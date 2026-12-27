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
  levels: [{ id, name, y, h }],                     // optional: a house's floors, see "A whole house"
  rooms: [room, …],                                 // optional: more rooms (each like `room`, plus id, name, level)
  room: { h, slope: "none" | "x" | "z" | "roof-x" | "roof-z", h1,   // ceiling: see "Ceilings"
          plan: [{ x, z, name, c, hide }, …],       // the floor plan, corners in order: see "The floor plan"
          w, d,                                     // kept by the page: the plan's far corner (max x, max z)
          features: [ … ] },                        // windows, doors, recesses, build-outs: see "The room's walls"
  stock: [{ id, name, kind: "sheet" | "timber", t, w, l, color, note, price, saw, from, code }],   // saw: false = cut at home, left off the saw's list (storeCut: "…" prints one instruction for it on the cut sheet). from: another stock's id = this board is itself cut from that stock, as one piece called `code` (a wide strip from the store, ripped into narrow pieces at home)
  items: [
    { id, kind: "piece", name, note, stock, dims: [L, W, T], axes: [axis of L, axis of W, axis of T], pos: [x, y, z],
      tape, cutDims: [L, W], up },                                // optional: taped edges, cut bigger to scribe, face up when lying flat
    { id, kind: "box",  name, size: [x, y, z], pos, from },      // something in the way: a machine, a cupboard (from: the step it appears in)
    { id, kind: "pipe", name, axis: 0 | 1 | 2, dia, len, pos },  // axis 0 = along x, 1 = up, 2 = out
    { id, kind: "furniture", type, name, size: [x, y, z], face, pos }   // see "Furniture"
  ],
  steps: [{ id, title, text, pieces: [item ids], play }],  // text: one instruction per line; play: see "The 3D walkthrough"
  hardware: [{ id, type, … }],                       // hinges, joints, shelf pins, handles, brackets, legs, …: see below
  cut: { kerf, trim, rotate },                        // saw cut, edge trim, may pieces turn on the sheet (note: "…" prints a line for the saw desk)
  play                                                // optional extras for the 3D walkthrough: see below
}
```

## The floor plan

The room can be any shape: a list of corners going round the room, in room coordinates (x, z). Wall *i* runs from corner *i* to corner *i + 1*, and the last wall runs back to the first corner. Walls may meet at any angle.

```js
plan: [{ x: 0, z: 0, name: "back wall", c: "osb" },   // c: the wall's finish: plaster (default), osb, brick, wood
       { x: 2605, z: 0, name: "right wall" },
       { x: 2605, z: 3400, name: "front wall", hide: true },   // hide: no wall drawn (the side you look in from)
       { x: 0, z: 3400, name: "left wall" }]
```

- The plan always starts at 0: its left-most corner is on x = 0 and its back-most on z = 0. If an edit moves it, the page shifts the plan and every item back by the same amount, so nothing moves relative to the walls.
- On the Room tab the plan is drawn to scale. Drag a corner (it snaps to the grid and lines up with the other corners; Alt places it freely), double-click a wall to put a corner in it, double-click a corner to take it out, or type each wall's length and direction ("runs at", in degrees: 0 along +x, 90 along +z). Typing a length stretches the room: the end of that wall and every corner beyond it move together, so walls square to it keep their size. "Start from" gives a rectangle, an L-shape, an alcove or a cut corner.
- Rooms saved before floor plans (`w`, `d`, `walls: { back, left, right, front }`, `surface`) are turned into a plan when they're opened, with their features moved to wall numbers (`workshop/room.js` `normalizeRoom`).
- Things are checked against the plan exactly: a piece that sticks out through any wall is flagged, unless that part stands in a recess, a window or a door opening that's at least as tall as it.
- In the console: `walls()` lists them (length, direction, ends), `wall(i, { len, angle, name, c, hide })` changes one, and `plan([...corners])` sets the whole plan.

## Ceilings

- `"none"`: flat at `h`.
- `"x"` / `"z"`: slopes from `h` at the room's left (x) or back (z) edge to `h1` at the other edge.
- `"roof-z"` / `"roof-x"`: a pitched roof, `h` under the ridge and `h1` at the low sides. The ridge is halfway across unless the room gives `ridge` (its x or z on the plan, for a room off to one side of the roof): then `h1` is the height at the edge furthest from it, and the nearer edge is higher at the same pitch.
- `dormer: { h, side: "lo" | "hi" }` on a pitched roof: on that side of the ridge (the back `"lo"` or front `"hi"` for roof-z) the ceiling is never lower than `h`, a flat ceiling out to the dormer's front wall. `"roof-z"` has the ridge running left to right with the roof coming down at the back and the front, as on most Dutch terraced houses. The walls under it come to a point (gables), and the ceiling is drawn as two pieces folded along the ridge.

## A whole house

A design can hold a whole house: `levels` (floors) and more `rooms`. Without them it's one room on the ground floor, as before.

```js
levels: [{ id: "g", name: "Ground floor", y: 0, h: 2600 },     // y: this level's floor above the ground floor's floor
         { id: "l1", name: "First floor", y: 2900, h: 2500 }], // h: ceiling height for new rooms on it
room:  { id, name: "Living room", level: "g", plan, h, … },    // the first room
rooms: [{ id, name: "Kitchen", level: "g", plan, … }, …]
```

- All rooms share one floor plan grid, so rooms on different levels line up. Items are in house coordinates: y is measured from the ground floor's floor, so a bed upstairs has `pos[1]` = that level's `y`. An item belongs to the level whose floor it stands on.
- Leave a gap between two rooms for the wall between them (100 for a stud wall, 200 or more for brick). A door in either room's wall, as deep as that gap, makes the opening through it: things may stand in a doorway, but not in the wall.
- The Room tab, top to bottom: the levels, the plan of that level, its rooms, then a card for the room you picked with parts that fold open: **Room** (name, kind, heights, ceiling, level), **Walls** (name, length and shown; click a wall's number or the wall on the plan for its direction, finish and corners; the shape presets), **Windows & doors**, and **Level** (its name, the height of its floor). Furniture, blocks and pipes are under "In the room".
- On the Room tab: the level buttons at the top (the levels above the one you pick are hidden, like lifting the floor off), "+ Level" (a new floor on top of the highest ceiling plus 300 of floor, starting with the rooms below), the rooms on that level (click one, or click it on the plan), "+ Room". The plan shows the other rooms on the level, and the level below as dashed lines. In 3D, the walls of the rooms you're not editing are see-through.
- File tab → **New house** starts a three-storey Dutch terraced house (5.4 × 9 m, attic under a pitched roof) to change to yours.
- In the console: `levels()`, `showLevel(nameOrId)`, `addLevel({ name })`, `rooms()`, `selectRoom(nameOrId)`, `addRoom({ name, level, plan })`, `removeRoom(nameOrId)`. `room()`, `plan()`, `wall()`, `walls()` and `addFeature()` act on the room being edited.

## Thick walls, floors and the roof

A house (more than one room or level) is drawn solid:

- Every wall gets a thickness behind its face: half the gap to a room on the other side, or the level's `outer` where there's none (an outside wall). A corner's `t` sets it for the wall that starts there (`{ x, z, name, t: 100 }`). Windows and doors go right through; corners are mitred.
- A room with `void: true` is an opening in the floor, a stairwell: no floor and no ceiling, its hidden walls open (a balustrade), its other walls real. Stairs only need their bottom step to stand in a room; they may climb over walls and through the floor above.
- Floors between levels: one under each room upstairs, from the highest ceiling below to its floor (none under a void). A flat roof goes on rooms with nothing above them.
- A level's `roof`: `{ k: "z", ridge, h, pitch, t: 250, over: 300, from, to, lo, hi, dormers: [{ side, a: [from, to], front, h }] }`. `k` is the way it slopes (`"z"`: ridge running left to right), `h` the ceiling under the ridge from the level's floor, `from`/`to` the outside of the gable walls, `lo`/`hi` the outside of the front and back walls, `over` the overhang at the eaves. A dormer's `front` is the outside of its front wall and `h` its ceiling. Give the attic rooms the same ridge, pitch and dormer so their ceilings match. Under a level with a roof, the floor runs under the whole roof (past the knee walls).
- Doors: `swing` is `"in-start"` (default), `"in-end"`, `"out-start"`, `"out-end"` (in or out of the room, hinged at the start or end of the opening along the wall), `"in-both"` / `"out-both"` (French doors) or `"none"` (sliding). The plan shows the swing.
- A door or window drawn in one room's wall is cut through the room on the other side too (`withOpenings` in `house.js`), so it only needs adding once.
- **Floor plans (PDF)** on the File tab opens `plan.html`: each level to scale, walls to thickness, doors with their swing, windows, stairs and furniture from above, room names, areas and wall lengths. Stairs are drawn the Dutch way: on the floor they start from, the treads up to the cut (1.3 m up, dashed) and the walking line from a dot at the bottom step; on the floor above, the rest of the treads and the walking line on to an arrow at the top. Gardens are left out of the floor area totals. Print it or save it as PDF.

## Gardens

- A room with `outdoor: true` is outside: a garden, a yard, a terrace. Its walls are fences (40 thick, as high as its `h`; hide the ones you don't want), it has no ceiling, floor slab or roof, and the house walls next to it stay outside walls. `ground` is `"paving"` (default), `"grass"` or `"gravel"`. On the Room tab: "This is: outside".
- A shed is just a room on the ground floor (brick walls, its own `h`) with a door into the garden.
- Garden furniture in the catalogue: an overkapping (a roof on posts, glass strip at the back, falling 150 to the front), a pergola (open slats on posts along its front), a raised pond, a barbecue, a corner lounge sofa, a round side table, a garden table, chair and bench, trees (you walk under their crowns), shrubs, a hedge, a low stone wall (planter), and a lawn and planting beds (`gardenbed`) that lie on the paving.
- A front garden is an outdoor room in front of the street facade with all its walls hidden (no fences).

## Sync (a private GitHub repo)

- `workshop/sync.js` keeps designs in a private GitHub repo of the user's own (for Lloyd: `klusboek-private`), at the same path as in the site folder: `designs/<id>.workshop.json`. The site's own repo is public, so a private design never goes there.
- Each browser connects once on the File tab → Sync: the repo's name and a fine-grained GitHub token (that repo only, Contents read and write), kept in that browser's localStorage. It refuses a public repo.
- A design is synced once it's in the repo ("Sync this design"). Every change is saved there 2 s after you make it (and when you leave the tab); coming back to the tab fetches a newer copy saved elsewhere. A save never goes over a newer copy: the File tab asks which one to keep.
- `fetchBest(id)` in `store.js` opens the newest of the site file and the synced copy, so `?d=private/<name>` works on the live site too, on every page (Workshop, 3D build, cut sheet, floor plans).

## Walking through it

- **Walk** in the 3D view (or the W key) puts you in the person's shoes, where they stand (the room you're editing), with the view filling the browser window. The mouse looks round as in a game (no clicking). W A S D or the arrows walk, Shift runs. Esc frees the mouse; click the view to look round again. Q (or "Stop walking") ends the walk, brings the page back as it was and eases the camera out over where you stopped. Where the browser can't capture the mouse (inside a frame), you drag to look instead. Doors swing (or slide) open as you come up to them and stop you until they're open; walls, furniture and fences stop you; you can climb the stairs and fall down a stairwell. Every room gets a lamp in the middle of its ceiling while you walk.
- `workshop/walk.js` holds the world (`walkWorld(D)`: floors, stair treads, walls, blocks, and `dyn` for the doors as they swing) and one step of walking (`walkStep`).
- In the console: `walk({ x, z, feet, look, pitch })` (look in degrees: 0 towards the back wall, 90 to the left; call it again while walking to turn or move), `walkFor(key, ms)` (walk with a key held: `"f"` forward, `"b"`, `"l"`, `"r"`), `walking()` (where you are), `stopWalk()`.

## Speed

- The 3D views draw only when something changes or moves: the view turning, a step playing, walking, the mouse or keys in use, or the design changing. Shadows are worked out again only when the design changes. Code that changes the scene some other way calls `redraw(true)`.
- Everything that doesn't move (walls, floors, ceilings, a piece of furniture's parts, the room on the 3D build page) is baked into one object per material by `workshop/merge.js` (`bake(group, pickable)`); `tipOf(hit)` and `srcOf(hit)` still tell which face or thing the mouse is over. Use one shared material per colour, not one per object, or nothing can be merged.
- While walking, three room lamps move to the rooms nearest you (every light costs every pixel). When frames can't keep up (under about 40 a second while moving), the view drops to fewer pixels per screen point.
- While you drag a piece, or a corner on the plan, the design is worked out once per frame (the last mouse move wins), and the holes and fittings wait until you let go.
- On sharp screens (2 pixels per point and up) the view is drawn without antialiasing: the extra pixels already smooth the edges. The name labels only write to the page when they move.
- `stats(ms)` in the console: frames a second, the cost of a frame, of `buildRoom` and of `syncAll` in ms, draw calls, triangles and objects.

## Private designs

A design in `designs/private/<name>.workshop.json` is left out of git (`.gitignore`), so it stays on this computer: open it with `workshop.html?d=private/<name>` (and `builder.html`, `plan.html` the same way). Use it for your own house.

## Furniture

```js
{ id, kind: "furniture", type: "bed", name: "Double bed (160)", size: [1600, 1000, 2100], face: 0, pos: [x, y, z] }
```

- Two pieces of furniture only clash where their parts do (a table's legs, the L of a sofa, a pergola's posts), and a rug, lawn or planting bed never clashes: things stand on it.
- `size` is in room axes like a block's: the space it takes. `face` is where its front points: 0 out from the back wall (+z), 1 right (+x), 2 towards the back wall (−z), 3 left (−x). Turning it (R) turns it a quarter on the spot and swaps the x and z sizes; it doesn't tip.
- `workshop/furniture.js` draws each type from simple real-size parts: sofa, armchair, coffee table, TV unit, TV, bookcase, rug, plant, dining table, chair, beds (160, 140, 90), wardrobe, bedside table, desk, kitchen base and wall units, tall fridge, washing machine, dryer, wall-hung toilet, washbasin, shower, bath, radiator, straight stairs. Stairs may run up through the ceiling.
- Also: a kitchen run (base units on a plinth under one worktop, as long as you make it: a unit about every 600), a run of wall cabinets, a hob and a sink to stand on the worktop, and turning stairs.
- Turning stairs (`type: "stairs-turn"`): `turn: "left" | "right"` (as you climb), `wind: "top" | "bottom" | "both" | "none"` (where the quarter turns are: winders, as Dutch stairs have), `closed: true` (boarded in underneath). `size` is [width of the flight, rise, depth]; the steps are spread evenly along the walking line (half way across) at about 190 a rise. With bottom winders you step on from the side, with top winders you step off to the side. `stairPlan(W, H, D, { wind })` in `furniture.js` gives the treads; `stairOnPlan(item)` gives what a floor plan draws. On the Piece tab: "It turns", "The turn is", "Boarded in underneath".
- A part may be a box, or `{ prism: [[u, v]…], y: [y0, y1] }` (an upright prism) or `{ hex: 8 corners [u, y, v] }` (any six-sided block); those come out of `furnitureParts` with a `mesh` (triangles) and an `outline` (from above).
- On the Room tab, "Furniture" places one in the nearest free spot to the middle of the room you're editing. In the console: `catalogue()`, `addFurniture("Wardrobe", { pos, face })`.

## The room's walls

`room.features` are things in or on a wall, drawn by `workshop/room.js` in both the Workshop (Room tab, "Windows & doors") and the 3D build page:

```js
{ id, name, wall: <wall number, from 0>, kind: "window" | "door" | "recess" | "buildout",
  a: [from, to],        // along the wall, from its first corner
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
| `hinge` | `door`, `side`, `count` (0 = by door height: 2 up to 1000, 3 to 1600, 4 to 2200), `ends` 100, `cupIn` 22.5, `plateBack` 37, `plateD` 2.5, `plateDepth` 10 (5 and 12 for plates that come with their own euro screws) | Ø35 × 13 cups in the door's back face; 2 pilot holes per plate on the side, 37 back from its front edge, 32 apart; the hinge drawn in 3D |
| `joint` | `a`, `b` (either order), `count` (0 = by length), `ends` 50, `gap` 300 (at most apart), `len` 50 (screw length: 7 × len) | Confirmats through the face of one board into the edge of the other: Ø7 through the face, Ø5 × (len − 5) into the edge |
| `pins` | `piece`, `face` "+" or "−" (the side of its thickness axis), `from` (first hole from the board's bottom end; 0 = centred), `count` 12, `pitch` 32, `rows` [37] (mm from the front edge), `d` 5, `depth` 10 | Shelf-pin holes |
| `handle` | `door`, `edge` left/right/top/bottom, `in` 40, `from` (first hole from the door's bottom or left end; 0 = centred), `c2c` 160 | Two Ø5 holes through the door, and the handle |
| `hole` | `piece`, `off` [x, y, z] from the piece's `pos`, `dir` ("+z" = drilled towards +z), `d`, `depth` | Any single hole |
| `bracket` | `a`, `faceA` (e.g. "-x": the face of A looking towards −x), `b` (a piece, or "wall:back", "wall:left", "wall:right", "floor"), `faceB` (not needed for a wall), `at` (positions along the corner from the left, bottom or front) or `count` 2 + `ends` 100; `screw` = the shopping-list name of the screw into the wall | Small steel corner brackets in the inside corner between the two faces |
| `legs` | `pieces` (the boards whose undersides sit on the legs, all at the same height), `x` (from the group's left), `z` (rows from its front; default 80 and depth − 80) | Plates, adjustable legs and feet down to the floor |
| `clips` | `piece` (the plinth), `legs` (a legs rule id; default the first) | A clip on the back of the plinth at each leg of the nearest row |
| `fitting` | `piece` (or none: room coordinates), `items` (3D page items, see below, measured from the piece's `pos`), `buy` (shopping-list name), `qty` (default one per item), `until` (step id it comes off again) | Anything else: cover caps, shelf pins, grilles, screws, a temporary bracing plate |

**When it happens on the 3D page.** Every hole and fitting has a stage: `drill` (holes), `plate` (hinge plates and their pilots), `door` (hinge cups and arms), `fit` (everything else that's fitted), `legs` (the legs themselves). A rule's `step: "<step id>"` sets all of them; `steps: { drill: "s-6" }` sets one stage. Without either, it shows from the step its board goes in. A joint's `mark` is the step its centres are pencilled. The fridge cupboard uses all of these.

**Edge tape** lives on the piece: `tape: ["W+", "L-"]`. `W±` are the two long edges (the ends of the width axis) and `L±` the two ends. Set it with `update(name, { tape: [...] })` or the checkboxes on the Piece tab. The Cuts tab adds up the metres per tape width (board thickness + 4).

**Cuts.** `workshop/cutting.js` packs the pieces (guillotine cuts on sheets, first fit on planks; of two layouts the one with fewer sheets, then fewer cuts) and keeps every saw cut, so the Cuts tab lists the order to saw each sheet in: each cut runs right across the part being cut, at a distance from its left or top edge. `node tests/run.mjs` checks the cutting on thousands of random layouts (every piece at its exact size, a saw cut between any two, nothing off the sheet, the cuts end in exactly the drawn pieces) and the fridge cupboard against its written plan. `cutsheet.html?d=<id>` prints the same plan for the saw desk (layouts, saw order, a pieces checklist), from the same functions.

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
| `room(patch)` | e.g. `{ slope: "z", h1: 900 }`; `{ w, d }` alone makes it a plain rectangle of that size |
| `walls()` | Every wall: number, name, length, direction in degrees, its two ends, finish, hidden |
| `wall(i, patch)` | Change wall *i*: `{ len, angle, name, c, hide }`. A new length or direction stretches the room |
| `plan(corners)` | Set the whole floor plan: `[{ x, z, name, c, hide }, …]` |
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
