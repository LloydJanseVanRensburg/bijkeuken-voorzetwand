# Bijkeuken build journal

Photo journal and build plans for the bijkeuken: an insulated stud wall, then a fridge cupboard and laundry corner. Served by GitHub Pages.

- `index.html`: home: the journey, with photos per part and links to the plans

**Part 1 · Stud wall**
- `wall.html`: plan and cut list: frame and OSB layout to scale, Hornbach cut lists, shopping list, connection details, step-by-step build
- `zaagplan.pdf`: printable version of the plan
- `prep.html`: get-ready checklist and drill map
- `brackets.html`: where every 90° bracket goes and how each joint is fitted
- `pipes.html`: how the frame clears the water pipe along the floor

**Part 2 · Laundry corner**
- `cupboard.html`: plan of the fridge cupboard, worktop, hatch and BOAXEL shelving from the measured sizes, with cut list, sheet plan and shopping list
- `cupboard-build.html`: step-by-step build guide for the cupboard, flat-pack style: drill maps, assembly order, drawings drawn in the page, and links to background reading

**3D build tool** (for this and later home projects)
- `builder.html`: plays a project's build steps in 3D at real size (1 unit = 1 mm): parts move from the floor into place, with dimension lines, a snapping tape measure, a 1.80 m person for scale and see-through boards. `builder.html?p=<id>` picks the project.
- `builder/builder.js`: the tool (three.js)
- `projects/`: one file per project, listed in `projects/index.js`; `projects/README.md` explains the format. `fridge-cupboard.js` is the first.

- `workshop.html` + `workshop/workshop.js`: design freely at real size. Set up a room (sizes, sloped ceiling, walls, blocks and pipes in the way), cut pieces from a wood list (Hornbach sheet and timber sizes), and drag, turn, stack and type exact positions. It flags overlaps, pieces through a wall or the ceiling, and pieces longer than the stock. The Cuts tab packs the pieces onto sheets (guillotine cuts, with the saw kerf) and planks, draws each sheet like a store cut sheet, and says how many to buy, with prices if you fill them in; the big view prints. Hardware (hinges, confirmat joints, shelf-pin rows, handles, corner and wall brackets, legs, plinth clips) and edge tape are added per board on the Piece tab and place themselves; the Cuts tab then shows a drilling sheet per board and the hardware to buy. The Steps tab puts the pieces in a build order (or suggests one from the floor up), previews each step in the view, and opens the design in the 3D build page; it can also export it as a `projects/` file. Designs are kept in the browser and can be exported as `.workshop.json` files.
- `designs/`: Workshop designs kept on the site, listed in `designs/index.js` and opened with `workshop.html?d=<id>`. `fridge-cupboard.workshop.json` is the fridge cupboard, made from its 3D build project by `workshop/from-project.js`.
- `workshop/API.md`: how Claude (or any AI) works on a design: edit the file in `designs/`, paste it as text (File → Copy for Claude), or call `window.workshop` in the page.

**3D model**
- `model.js`: the 3D model of the planned bijkeuken on the home page (three.js)
- `vendor/`: three.js r160 (MIT licence), kept in the repo so the site loads nothing from other servers except Google Fonts
