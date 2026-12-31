# City Foundations Map Builder (POC)

Single-page planner for Tired World Studio's City Foundations kits (TWHX009, TWHX049, TWHX061).
One floor, 8x8 risers (48" x 48", 6" per riser). No dependencies, no network.

See `docs/local-build-and-run.md` for how to build, run and test this locally.

Icon brand sheet (open in a browser): `docs/icon-brand-sheet.html`; rebuild with `python3 tools/build_brand.py`.

## Using it
- The map fills the window, with a **2D / Isometric** toggle over its top right corner. The parts list is the only panel beside or below it.
- **Menu bar** (fixed to the top of the window): *File* has New (asks before discarding the map, and also empties the undo history) and Export (the map as text to copy). *Edit* has Undo, Redo, the selected tile (what is on it, then rotate, remove topper or booster, remove each wall by itself, and remove riser; with several tiles selected the walls share one item), Clear Board (asks first; one undo step) and Settings. *View* has Print List (with the number of parts still to print) and Inventory. *Help* has Rules, Touch gestures or Keyboard shortcuts, and About. The entries are the `MENUS` list and `tileItems()`, the shortcut tables are `SHORTCUTS`, the touch gestures are `GESTURES`, and the version shown in About is `APP_VERSION`, all in the template. Arrow keys move and Esc closes.
- **Panels**: Print list, Inventory, Rules and Settings. Each opens as a modal over the board; close with X, Esc or a click on the backdrop. Focus is kept inside the dialog, and board shortcuts (R, Q, E, Delete) are ignored while it is open. The modal markup is in `#modal`; the render functions still write to `#bom` and `#rules`.
- **Inventory** (View menu): counts the parts already printed, in the parts list's groups and order plus *Clips & pipes*. Each row has a minus button, a count box and a plus button; group totals and a grand total follow. The counts are the same `owned` map as the print list's *Own* column (`renderInventory`, `setOwn`), saved in this browser. They belong to the app, not to a layout: Copy layout leaves them out and Load layout never changes them. **Paste from tracker** reads a print tracker table copied as text (part, kit, printed count, print time), lists what would change and saves only on Replace. Times are kept beside the counts in `times` (seconds to print one of a part) and follow the same rule.
- **Print time** (Print List): the time for one part under its name, then two totals, the whole map (need x time) and what is left to print. Parts without a time count as 00:00:00 and are pointed out. The CSV has both times.
- **Floor widget**: a translucent badge over the top-left of the board. While the floor is unfinished it shows only `Risers n/64` and `Toppers n/64` (hover for the list of cells still missing). When every cell has both, it shows just the `Complete, ready to print` badge.
- **Drag the board to rotate it**, in either view. Isometric: drag left/right to turn, up/down to tilt (20-55 degrees).
  2D: grab and turn the board like a dial. Release near a standard view and it snaps to it.
  Double-click empty board (or the crosshair icon) to reset. Q / E turn 90 degrees. Touch: horizontal drags rotate, vertical drags still scroll the page.
- **Drag-to-fill**: with a riser, booster or topper selected, press on a cell and drag to another: the block between them (a rectangle in board coordinates) lights up and is filled on release. Cells that already hold that kind of tile, and blocked cells, are skipped; the status line counts them. One undo reverts the whole sweep, Esc cancels it. A plain click still places one part (and replaces what is there). Walls are not swept. To rotate while a part is selected, start the drag on empty space outside the cells. While a fillable part is selected the board stops scrolling the page on touch so a finger can sweep.
- **Corner walls**: Square Corner Outer wraps an outside corner of a 4 Way Riser (NE, SE, SW, NW) and uses the two faces that meet there, which must have no riser against them. Square Corner Inner (`inner: true`) lines an inside corner: it is stored on the *empty* cell whose corner it fills and clips to the two risers beside that cell, which must both have slots. `partSlots()` gives the half-faces any wall part uses and `wallsUsing()` finds who holds one; `wallsNextDoor()` lists the walls clipped to a riser but stored on another cell, so they can be removed from either riser or from the empty cell. All are kept in `lv.walls` under the corner code as the side, so undo, cascade and the print list reuse the wall paths. Clips per corner (`CLIPS_PER_CORNER`) = 2, one per leg. A saved layout with an Inner corner on an outside corner loses that piece when it loads, with a notice.
- **Corner legs and colliding walls** (decided 2026-12-23): each leg of a square corner takes 3in, half a face, so a 3in wall or another corner fits beside it. Two walls may not meet at an inside corner without an Inner corner, because they would need the same space; Board Edging is exempt. Both are in `partSlots()` and `check()`.
- **Round corner parts**: `riserRound` (Corner Riser Round, rotation kept in `cell.rr`: 0 NE, 1 SE, 2 SW, 3 NW), `cobbleRound` / `boardRound` toppers, `boosterRound`, `boosterCornerCobble` / `boosterCornerFlag`, and `wallRound` (stored as a corner-code wall at the round corner). Rules are in `check()` (round caps need a round riser at the same rotation; straight walls only on the straight faces); `rotate()` turns a topper or a round riser with its cap. Curved shapes share `roundOutline` / `spandrel` / `bandPoly` / `prismSvg` in `thumbs.js` between thumbnails, the 2D board and the isometric board. Clips (measured): a round riser's straight faces join like a 4 Way Riser, its curved faces with 1 clip; Round Corner Wall = 2.
- **Tile selection**: `sels` (all selected cells) and `sel` (last picked). Select mode / Ctrl-drag sweeps a block via the same `drag.area` path as drag-to-fill (`applySel`); `#selbar` buttons call `bulkRemove` / `bulkRotate`, each one history step.
- **Touch gestures and keyboard shortcuts**: one window with a Touch tab (small animated SVG pictures) and a Keyboard and mouse tab. The menu entry's name and the first tab follow the last pointer used, or the device before any use (`onTouch()`). The group for what you are doing (placing, selecting, zoomed in) comes first with a "Now" mark (`keyNow()`). The pictures stand still when the device asks for reduced motion. A new gesture or shortcut needs a line in `GESTURES` or `SHORTCUTS`. In `SHORTCUTS`, a key name in [brackets] is drawn as a keycap; the symbols on special keys are `KEY_ICONS`. `tests/gestures_test.py`.
- **6in walls across a joint**: a 6in wall or stairs can also sit half on one riser and half on the next (sides `Nba`, `Eba`, `Sba`, `Wba`: half b of the riser it is stored on, half a of the riser to the east or south). `isJoint()`, `JOINT_STEP` and `partSlots()` in the engine. On the board, the joint is the main target: it takes the long stretch around the joint (`JW`), and the face targets beside it keep only the short middle of their riser, so both can be clicked; hovering shows the full wall. `tests/joint_test.py`.
- **6in Stair Walls facing each other**: their stairs stick out .63 of a tile each, so two of them straight opposite across a one-tile gap are refused. Half a tile apart or two tiles apart they fit. `stairFlight()` and `check()` in the engine; the refused side stays visible in red and says why (`tgtShown()` in the template).
- **3in walls**: take half a face (sides `Na`/`Nb`, `Ea`/`Eb`, ...). Each face has two half slots; a 6in wall takes both, and a square corner's leg takes one (`partSlots` in the engine). Clips per 3in wall (`CLIPS_PER_HALF`) = 1, measured from the part.
- **Zoom**: 1x (default), zoom out to 0.75x / 0.5x, zoom in to 1.5x / 2x (3x was dropped for speed; `ZOOMS` and `ZDEF` set the levels). No buttons on screen: mouse wheel, keys `+` `-` `0`, or a pinch (zooms at the pointer), two-finger pinch on touch. Pan when zoomed with Shift-drag, middle-drag or two fingers; plain drag still rotates. It only changes the SVG viewBox, so nothing is re-rendered; the compass and caption are counter-scaled to stay put. Reset view / double-click / the level label return to 1x. `ZOOMS` in the template sets the levels.
- **Edit sessions**: picking a part starts an edit and adds a green check and a red X to the toolbar. Check keeps everything and returns to view state. X stops placing; if the board changed during the edit it asks whether to undo it (Yes = restore the board and undo history to how they were when the part was picked, No = keep, Keep editing = go back); with no changes it just exits. Esc = X. Switching to another part stays in the same edit, and clicking the selected part again acts as the check.
- **Toolbar**: icon buttons (undo, rotate view, reset view, select tiles, rotate topper, clear - asks first, the check/X while editing, and Settings). It floats over the bottom of the map. The map fills the window under the menu bar; the parts list sits beside it (P hides it) or, on upright and narrow windows, in a strip under it that opens to the full list.
- **Settings** (gear icon, opens a modal; changes act immediately and are remembered). Two tabs: **UI** holds everything below; **General** holds *Add Board Skirt*, a switch that is disabled until the feature is built. On the UI tab: *FPS counter* shows the frame rate in a small badge under the floor badge at the top left of the board; *3D graphics* draws the isometric board with the graphics card (WebGL) and detailed walls, on by default; without one, or with it off, the simpler SVG board is used; *Row and column headers* shows or hides the letters A-H and numbers 1-8 along the board edges (2D and isometric); *Grid labels* shows or hides the cell names (A1, A2 ...) on the board in both views; *Part sets* has a checkbox per kit (`PART_SETS`), which filters the parts list and the inventory only (`inShownSet`): placed parts, the print list and saved counts are unaffected, and a part in several sets stays while any of them is on.
  Position, docked state, display mode and view angles are remembered in the browser.

## Files
- `src/engine.js`  Rules engine, UI-independent: part catalog, placement checks, cascade pruning, BOM, floor status.
- `src/app.template.html`  UI. `/*ENGINE*/` is replaced at build time. Sections: "view state", "flat (top-down) renderer",
  "isometric renderer, free camera", "view control", "floating toolbar".
- `src/thumbs.js`  Part art. `glyph()` (flat tile art used by both board views) and `partThumb(part,{view,size})`, which returns a standalone SVG for any catalog part. No DOM, no CSS variables, so it also runs in Node. The palette, print list and inspector use it.
- `tools/build_assets.js`  `node tools/build_assets.js [outDir]` writes `assets/thumbs/`: `iso/*.svg`, `top/*.svg`, `png/{iso,top}/*.png` (256px, needs `rsvg-convert`), `sprite.svg` (one `<symbol id="cf-<partId>">` per part, iso view), `manifest.json` (id, name, kind, source kit, file paths) and `sheet.html` (contact sheet). New catalog parts are picked up automatically.
- `assets/thumbs/`  The generated output (61 parts x 2 views).
- `build.py`  Inlines the engine and thumbs into the template -> `dist/map-builder.html`.
- `dist/map-builder.html`  The built page (what the artifact serves). Open it directly in a browser.
- `screenshots/`  Rotation angles, floating and docked toolbar, phone layout.

## Tests (run from this folder; the browser tests write a few screenshot PNGs to the current directory)
- `node tests/test_engine.js`  Rule engine.
- Python tests need `pip install playwright` (+ `playwright install chromium`, or set executable_path in the script):
  - `tests/modes_test.py`  Place parts/walls and check rule feedback and cascade in both display modes.
  - `tests/round_test.py`, `tests/round_ui_test.py`  Round parts: layout screenshots at four angles, palette group, rotation.
  - `tests/sel_test.py`  Drag selection, add, bulk remove of toppers, walls and risers, undo, Esc, iso.
  - `tests/corner_test.py`  Corner targets, placement, face conflicts with walls, print list clips.
  - `tests/joint_test.py`  6in walls across a joint: real mouse clicks in both views, face targets still work, hover, removal from either tile, undo.
  - `tests/facing_stairs_test.py`  Two 6in Stair Walls across a one-tile gap: red target, reason shown, nothing placed, in both views.
  - `tests/half_wall_test.py`  3in wall targets, two per face, face sharing with 6in walls.
  - `tests/zoom_test.py`  Levels, limits, pan clamping, rotation while zoomed, keys, Ctrl+wheel, pinch, reset, persistence, 2D pivot.
  - `tests/edit_session_test.py`  Check, X with and without changes, Yes/No/Keep editing, Esc, undo history, docked and phone width.
  - `tests/menubar_test.py`  File, Edit, View and Help menus: every item, tile items, prompts, redo, keyboard use, phone widths.
  - `tests/gestures_test.py`  Performs every listed touch gesture on the board, then checks the Help window: right tab for the device, group in use first, phone width, reduced motion. Exits non-zero on a failure.
  - `tests/fullscreen_test.py`  Full screen button, F key and Esc, the exit button after scrolling, and the fallback where full screen is refused. Exits non-zero on a failure.
  - `tests/menu_test.py`  Menu, modals, focus, Esc/backdrop/X, edits inside the modal, badge, phone width.
  - `tests/inventory_test.py`  Inventory: groups match the parts list, buttons, typing, limits, search, link with the print list, persistence, phone widths. Exits non-zero on a failure.
  - `tests/paste_counts_test.py`  Inventory > Paste counts: reads the print tracker table in every copied form, previews changes, saves only on Replace, print times and their totals, phone widths. Exits non-zero on a failure.
  - `tests/part_sets_test.py`  Part set checkboxes: filtering, shared parts, placed parts kept, armed part, persistence, old saves, phone width. Exits non-zero on a failure.
  - `tests/area_fill_test.py`  Drag-to-fill in both views: preview, skipping filled cells, single undo, Esc, blocked cells, walls unaffected.
  - `tests/drag_test.py`  Real mouse drags: rotate in both views, no accidental placement, snapping, persistence.
  - `tests/touch_drag_test.py`  Phone: filling and selecting a block with a finger, also after a pinch and after a touch whose lift was never reported.
  - `tests/order_test.py`  Depth-order check. Ray-casts the 3D boxes at random camera angles and compares the true nearest box
    with the one the browser actually draws on top. Last run on a dense 8x8 layout (160 boxes): 40 angles, about 5,000 interior samples, 0 mismatches.
  - `tests/floor_widget_test.py`  Floor widget: requirement counts, Complete badge, placement inside the board card, phone width.
  - `tests/grid8_test.py`  8x8 board: dimensions, full-floor render timing with a wall or topper armed, 2D view, migration of an old 3x3 save.
  - `tests/workspace_test.py`  One-screen layout at seven sizes: map edge to edge, parts list and group buttons, messages in view, touch tilt, zoom at a point. Exits non-zero on a failure.
  - `tests/tb_test.py`  Toolbar: always docked under the board, no grip or pin, check/X, phone widths on one row.
  - `tests/flat_walls_test.py`  2D board: how far each wall and stair reaches out on every face and joint, the reach shown on hover, tile names above the stairs.
  - `tests/headers_test.py`  Row/column headers in 2D and isometric: shown by default, toggle, persistence, always inside the frame at 36 camera angles.
  - `tests/settings_test.py`  Settings modal: UI and General tabs, disabled Add Board Skirt switch, stacked toggles, FPS badge under the floor badge, grid labels in both views, immediate effect, persistence, Close and Esc.
  - `tests/iso_test.py`  Renders four angles and times the renderer (about 1-2.5 ms per frame).

## How the free-rotation isometric view works
- World: x = column, y = row, 1 unit = one 6in riser. Camera = yaw about the board centre + pitch, orthographic.
  Yaw 45 / pitch 35.264 is the classic isometric view. Heights are stylised (constants `H_*`, `T_*`).
- Everything is an axis-aligned box. Depth order for any angle: if a plane x=c, y=c or z=c separates two boxes, whichever side the viewer
  is on is drawn last. Pairs that disagree cannot overlap on screen, so they get no ordering edge. Then a topological sort (about 60 boxes).
- Topper art is a cached 2D tile mapped onto the box top with one SVG matrix, so it follows any rotation.
- Drag renders are batched with requestAnimationFrame. Hover highlight is pure CSS. A full render is a couple of ms.
- The 2D view is the same data drawn flat and rotated with one SVG transform; labels are counter-rotated to stay upright. Walls, corners and stairs are the 3D models seen from above at their measured size (`boardPlan()` in `thumbs.js`, cached per part and direction).

## Board size
`GRID` in `src/engine.js` is the only number to change (cell names, both renderers, the iso scale, wall sizes and the widget all follow it). Saved layouts and pasted JSON from a different size are padded or cropped to fit (`normalize()`), so an old 3x3 save appears in the top-left corner of the 8x8 board. Labels shrink above 5x5 and show just the cell name. A full floor with perimeter walls (160 boxes) renders in about 9 ms in the isometric view and about 4 ms in 2D; rule checks for target colouring are cached per frame.

## Where to change things
- Add a part: one `add(...)` line in `src/engine.js`. Stacking rules: `check()` there. Clip counts: `CLIPS_PER_RISER_JOINT`, `CLIPS_PER_WALL`.
- Tilt limits: `PITCH_MIN` / `PITCH_MAX`; snap tolerances: `snapTarget()`; drag sensitivity: the `0.5` and `0.3` in the pointermove handler.

## Assumptions to verify against the printed kits
1. 2 openLOCK clips per riser-to-riser joint, 2 per wall. Two Board Level Risers side by side clip together too; a Board Level Riser next to a tall riser is not counted (`risersClip()`).
2. Board Level Riser has no wall slots (inferred).
3. Walls sit on the outside face of a riser; a neighbouring riser against that face blocks it.
4. Booster Ring and Topper are mutually exclusive on one riser.
5. Heights in the 3D view are stylised, not measured from the models.

## Not included yet
Floor 2 UI (engine supports it), multi-tile pieces (bridges, inset stairs, round corner risers, ruined risers), 3in walls.

## Assets
No external assets. All part art is generated by `src/thumbs.js`; `assets/thumbs/` is its exported output. Each part is modelled once in code after its picture in the kit manual (doors, bars, pipes, loose planks and grates tell the numbered parts apart). They are simplified illustrations, not scans of the printed models. The City Foundations PDFs are not bundled.

## Code map
- `src/engine.js`  rules engine: data model, catalog of parts, `check()` (the stacking rules), `place()`, `remove()`, `prune()`, `bom()`. No UI code. Read the header comment first.
- `src/thumbs.js`  part art: flat tile art (`glyph`) and iso/top thumbnails (`partThumb`). Pure functions, also used from Node.
- `src/app.template.html`  the UI: CSS, markup, and one script. The script opens with a reading guide; sections are marked with `// ----------` lines.
- `src/fullscreen.html`  The full screen button, added before `</body>` by `build.py`. It works by itself, so other pages can use the same block.
- `src/glboard.js`  The WebGL board, pasted in at `/*GLBOARD*/`. Used when the browser has a graphics card and Settings > 3D graphics is on; otherwise `renderIso()` draws the SVG board. Both use the list from `boardBoxes()`. Its reading guide is at the top of the file. Test: `tests/webgl_test.py` (`?gl=1` lets it run without a graphics card).
- `build.py`  pastes the engine and part art into the template and writes `dist/map-builder.html`.
- `tools/build_assets.js`  writes `assets/thumbs/` (SVG, PNG, sprite, manifest, contact sheet).
- `tests/`  rule tests (Node) and browser tests (Playwright) for the UI, views, zoom, drag-fill, menu, edit sessions, corners and 3in walls.

## Parts list groups
The parts list files each part under the first group whose word appears in its name: Riser, Topper, Wall, Stairs, Booster Ring (checked in that order). A name with none of them goes to Other. The rule is `PART_GROUPS` in `src/app.template.html`.

**Risers (3)**
- 4 Way Riser 6x6 (`riser4`)
- Board Level Riser (`riserBoard`)
- Corner Riser Round 6x6 (`riserRound`)

**Toppers (30)**
- 6″ Topper 01 (`cf1Top01`)
- 6″ Topper 02 (`cf1Top02`)
- 6″ Topper 03 (`cf1Top03`)
- 6″ Topper 04 (`cf1Top04`)
- 6″ Topper 05 (`cf1Top05`)
- Cobblestone Topper 01 (`cobble01`)
- Cobblestone Topper 02 (`cobble02`)
- Cobblestone Topper 03 (`cobble03`)
- Cobblestone Topper 04 (`cobble04`)
- Cobblestone Topper Anchor (`cobbleAnchor`)
- Cobblestone Topper Skull (`cobbleSkull`)
- Cobblestone Topper Star (`cobbleStar`)
- Cobblestone Topper Drain (`cobbleDrain`)
- Cobblestone Topper Grate (`cobbleGrate`)
- Planks Topper 01 (`planks01`)
- Planks Topper 02 (`planks02`)
- Planks Topper 03 (`planks03`)
- Street Topper Straight 01 (`streetS01`)
- Street Topper Straight 02 (`streetS02`)
- Street Topper Straight 03 (`streetS03`)
- Street Topper Corner (`streetCorner`)
- Street Topper T (`streetT`)
- Street Topper X (`streetX`)
- Round Corner Cobblestone Topper (`cobbleRound`)
- Round Corner Boardwalk Topper (`boardRound`)
- Blank Topper (`blank`)
- Blank Topper Corner (`blankCorner`)
- Street Topper End (`streetEnd`)
- Street Topper Straight (no debris) (`streetSnd`)
- Street Topper T Single Footpath (`pathT`)

**Walls (13)**
- 6″ Retaining Wall (`wallCF1`)
- 6″ Retaining Wall Drain (`wallDrain`)
- 6″ Retaining Wall 01 (`wall01`)
- 6″ Retaining Wall 02 (`wall02`)
- 6″ Retaining Wall 03 (`wall03`)
- 6″ Retaining Wall 04 (`wall04`)
- 6″ Retaining Wall 05 (`wall05`)
- 3″ Retaining Wall (`wall3`)
- 3″ Transition Wall (`wall3T`)
- 6″ Retaining Wall 06 (pipes) (`wall06`)
- 6″ Transition Wall (`wallTrans`)
- 6″ Stair Wall (`wallStair`)
- Round Corner Wall (`wallRound`)

**Stairs (1)**
- 6″ Stairs (`wallStairsCF1`)

**Booster Rings (5)**
- Booster Ring (`booster`)
- 2 Peg Booster Ring (`booster2`)
- Corner Booster Ring (`boosterRound`)
- Corner Booster Ring Cobblestones (`boosterCornerCobble`)
- Corner Booster Ring Flagstones (`boosterCornerFlag`)

**Other (7)**
- Straight Single Footpath (`pathS`)
- Inner Corner Single Footpath (`pathInner`)
- Outer Corner Single Footpath (`pathOuter`)
- Square Corner Inner (`cornerInner`)
- Square Corner Outer (`cornerOuter`)
- Board Edging Straight (`edgeStraight`)
- Board Edging Corner (`edgeCorner`)
