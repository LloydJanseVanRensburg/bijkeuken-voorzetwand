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
          walls: { back, left, right, front } },    // true = there's a wall
  stock: [{ id, name, kind: "sheet" | "timber", t, w, l, color, note, price }],
  items: [
    { id, kind: "piece", name, note, stock, dims: [L, W, T], axes: [axis of L, axis of W, axis of T], pos: [x, y, z] },
    { id, kind: "box",  name, size: [x, y, z], pos },            // something in the way: a machine, a cupboard
    { id, kind: "pipe", name, axis: 0 | 1 | 2, dia, len, pos }   // axis 0 = along x, 1 = up, 2 = out
  ],
  steps: [{ id, title, text, pieces: [item ids] }],  // text: one instruction per line
  cut: { kerf, trim, rotate }                         // saw cut, edge trim, may pieces turn on the sheet
}
```

How `dims` and `axes` work for a piece:

- `dims` are how the piece is cut: length, width and thickness, with the thickness taken from the stock.
- `axes` say which room axis each of those lies along.

For example, a side panel standing up against the back wall, 2300 tall and 610 deep, is `dims: [2300, 610, 18], axes: [1, 2, 0]`. That puts its length up (y), its width out (z) and its thickness along the wall (x). Its size in the room is then x 18, y 2300, z 610.

It's easier to give a size in room axes and let the page work out `dims` and `axes`: `add({ stock, size: [18, 2300, 610], pos })`. The side that matches the stock's thickness becomes T. For timber, the side matching the stock's width becomes W.

## `window.workshop`

**Reading:**

| Call | What it gives |
|---|---|
| `describe()` | Plain-text summary: the room, every piece with its size and position, the steps, any problems and what to buy |
| `get()` | A copy of the whole design |
| `list()` | Every item: id, name, kind, note, stock, dims, size in room axes, pos |
| `find(nameOrId)` | One item |
| `issues()` | `[{ name, problems }]`: overlaps, through a wall, the floor or the ceiling, too long or wide for the stock |
| `cutList()` | Per wood: what to buy and the pieces grouped by size |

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

## From the design to the other pages

- **Steps tab → Open in 3D build** plays the design on `builder.html?w=<id>`. The conversion is `workshop/to-project.js`.
- **Export project file** writes a `projects/<id>.js` to keep on the site.
- `workshop/from-project.js` goes the other way: it turned the fridge cupboard project into `designs/fridge-cupboard.workshop.json`. Run it with `node workshop/from-project.js fridge-cupboard`.
