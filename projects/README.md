# Project files for the 3D build tool

`builder.html?p=<id>` opens `projects/<id>.js`. Each project is a plain ES module that exports one object.
Everything is in **millimetres**, in room coordinates: **x** along the main wall, **y** up from the floor,
**z** out from the wall face. A box is `[x0, x1, y0, y1, z0, z1]`.

Place every part and fitting where it ends up in the finished build. The tool moves it to the floor
(before it's used) or into the carcass in its current pose (lying, standing) for the steps before that.

```js
export default {
  id, title, place,            // shown in the header
  guide, plan,                 // optional links to the written pages
  storeKey,                    // localStorage key for the "done" ticks (shared with a written guide)
  tapeStep,                    // step where edge tape appears
  layout: { origin: [x, z], width, gap },   // where loose parts lie flat on the floor
  person: [x, z],              // where the 1.80 m reference person stands
  parts: [{ id, name, box, tape: ["z+", …], up: "x+" }],
    // tape: faces with edge tape; up: which face points up when the part lies flat
  items: [{ type, on, step, until, … }],
    // fittings and holes. on: part id (it moves with that part) or none (moves with the carcass).
    // step: the step it appears in (red in that step); until: the step it's removed.
    // types: box {b, c}, cyl {at, dir, r, len, c}, hole {at, dir, d, depth},
    //        confirmat {at, dir, mark}, cap {at, dir}, pin {at, dir}
    //   dir is "+x", "-y", … ; c is steel | dark | timber | fix | white
  room: { walls: [{ name, plane: "x"|"z", at, span, c }], ceiling: { y, span, label },
          context: [{ name, box, step }] },   // things that aren't built: machines, a fridge
  // for sloped rooms a wall or the ceiling can be four corners instead: { name, quad: [[x,y,z] ×4], inward: [x,y,z] }
  // and { quad, label }; a context item with pipe: 0|1|2 is drawn as a pipe along x, y or z filling its box
  poses: { pivot: [x, y, z], <name>: { rot, at: [dx, dy, dz] } },
    // carcass poses: rot = degrees about the x axis through pivot, then moved by at
  phases: { A: "…" },
  steps: [{
    phase, title, sub, do: [], parts: [], warn, check,  // the words
    build: [part ids],         // parts that go into the carcass in this step
    pose, duration,            // carcass pose from this step on, and how long the move takes (ms)
    flip: { id: "x-" },        // turn a loose part over for this step
    view: [x, y, z], focus: [ids] | focusBox: box,   // camera direction and what to frame
    dims: [{ a, b, off, on, text }],                 // dimension lines (on: part id)
    note: [[x, y, z, "text"]], arcs: [{ x, c: [y, z], r, a: [deg0, deg1], text, bad }],
    ceiling: true              // switch the ceiling on for this step
  }]
};
```

`pose` carries forward until a later step sets another, and `ceiling` switches it on and leaves it on. Everything else (flip, view, dims, notes, arcs) is for that step only.

To check a project in the browser console: `builder.go(7)` jumps to step 7; `builder.parts`, `builder.items` and `builder.camera` are there to poke at.
