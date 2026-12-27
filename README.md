# Klusboek

Home building projects, planned at real size before anything gets cut: plans, cut lists, photos, a design tool and step-by-step 3D builds. Served by GitHub Pages. No build step: plain HTML, CSS and JavaScript.

- `index.html`: home: the projects, and the two tools
- `tests/run.mjs`: `node tests/run.mjs` checks that cuts are exact and that the fridge cupboard design matches its written plan

## Bijkeuken (the first project)

- `bijkeuken.html`: the project page: the journey, with photos per part, the 3D model of the finished room and links to the plans

**Part 1 · Stud wall**
- `wall.html`: plan and cut list: frame and OSB layout to scale, Hornbach cut lists, shopping list, connection details, step-by-step build
- `zaagplan.pdf`: printable version of the plan
- `prep.html`: get-ready checklist and drill map
- `brackets.html`: where every 90° bracket goes and how each joint is fitted
- `pipes.html`: how the frame clears the water pipe along the floor

**Part 2 · Laundry corner**
- `cupboard.html`: plan of the fridge cupboard from the measured sizes: how it holds together, cut list, sheet plan, the Hornbach shopping list and what to check before anything is cut
- `cupboard-build.html`: step-by-step build guide for the cupboard, flat-pack style: which drill bit for which hole, drill maps, a small drawing for every action (made with `shots.js`), and links to background reading

## Tools (for every project)

- `plan.html`: floor plans of a Workshop design, every level to scale (walls, doors and their swing, windows, stairs with their walking line, furniture, gardens, room areas), to print or save as PDF.
- `workshop.html` + `workshop/`: design a build at real size. Set up a room, or a whole house with levels and rooms side by side (`workshop/house.js`), of any shape (a floor plan drawn to scale: drag the corners or type the wall lengths and angles; a sloped ceiling; windows, doors, recesses and build-outs in the walls (`workshop/room.js`, `workshop/plan-editor.js`); pitched roofs; gardens with fences and a shed; real-size furniture, garden furniture and stairs with winders (`workshop/furniture.js`); blocks and pipes in the way), cut pieces from a wood list (Hornbach sheet and timber sizes), and drag, turn, stack and type exact positions. It flags overlaps, pieces through a wall or the ceiling, and pieces too big for the stock. Hardware (hinges, confirmat joints, shelf-pin rows, handles, corner and wall brackets, legs, plinth clips, caps, pins, grilles) and edge tape are added per board and place themselves. The Cuts tab packs the pieces onto sheets and planks (`workshop/cutting.js`), draws each sheet like a store cut sheet with the order to saw it in, shows a drilling sheet per board, and says what to buy. The Steps tab sets the build order. **Walk** (or W) lets you walk through it as the person, with WASD and the mouse: doors open as you come up to them, and you can climb the stairs and go out into the garden (`workshop/walk.js`).
- `cutsheet.html`: the cut list to hand to the saw desk, in English: boards to buy, cuts per sheet, each sheet's layout with its saw order, and a checklist of the pieces. Nothing about drilling or prices. Print it or save it as PDF. `cutsheet.html?d=<id>` for a design in `designs/`, `?w=<id>` for one in this browser; the Workshop's Cuts tab has a button for it.
- `builder.html` + `builder/builder.js`: walks through a build in 3D at real size (1 unit = 1 mm): parts move from the floor into place, with dimension lines, a snapping tape measure, a 1.80 m person for scale and see-through boards. `builder.html?d=<id>` plays a design from `designs/`, `?w=<id>` one from this browser.
- `theme.js`: light and dark mode for every page. It follows the computer until you press the sun/moon switch in the menu; the choice is kept in this browser, and the 3D views change colour straight away (`workshop/theme3d.js`).
- `designs/`: the builds kept on the site, one `.workshop.json` file each, listed in `designs/index.js`. Each is the only copy of that build: the Workshop edits it and the 3D page plays it. `fridge-cupboard.workshop.json` is the bijkeuken's fridge cupboard, four boxes with no board over 1516 long so it fits in the car; `laundry-worktop.workshop.json` the worktop over the machines and the hatch over the open bay (sizes still partly guessed). Both share the same room: the open bay in the voorzetwand and the window bay in the kitchen wall.
- `workshop/merge.js` bakes everything that doesn't move into a few objects, so the 3D views stay smooth on a big house; both views draw only when something changes.
- `workshop/geom.js` (item sizes, rounding) and `workshop/store.js` (where a design comes from: the site file or your newer copy in this browser) are shared by the Workshop, the 3D build page and the cut sheet.
- `workshop/sync.js`: keeps chosen designs in a private GitHub repo of your own, so every browser opens the same copy (File tab → Sync).
- `workshop/API.md`: the design format, the 3D walkthrough fields, and how Claude (or any AI) works on a design.

**Shared**
- `model.js`: the 3D model of the planned bijkeuken on its project page (three.js)
- `vendor/`: three.js r160 (MIT licence), kept in the repo so the site loads nothing from other servers except Google Fonts
