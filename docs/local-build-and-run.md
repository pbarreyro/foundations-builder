# City Foundations Map Builder: build and run locally

How to build, run and test the City Foundations Map Builder (the interactive terrain planner for the Tired World Studio City Foundations kits) on your own machine. Written 2026-12-22. It describes the source archive `cf-map-builder-source.zip` (folder `cf-map-builder/`). Behaviour and rules are in the project doc `city-foundations-map-builder.md`.

## What you get
One self-contained web page: `dist/map-builder.html` (about 135 KB). It needs no server, no network and no libraries. Open it from disk in any current desktop or mobile browser. A published copy also lives at https://claude.ai/artifact/U2N4NSoYQadLJLo388g8mN.

## Technical stack
| Layer | What is used |
|---|---|
| Language | Plain JavaScript (ES2020, no modules, no transpiler) |
| Rendering | Hand-built SVG, drawn from JavaScript strings. 2D top-down view and an isometric view with its own camera, painter's-algorithm depth sort and curved-shape support. No canvas, no WebGL, no framework |
| UI | One HTML template with inline CSS (CSS variables for light and dark) and one script wrapped in an IIFE |
| Rules engine | `src/engine.js`, pure JavaScript with no DOM access. It runs in the browser and in Node |
| Part art | `src/thumbs.js`: flat tile art and thumbnails for every part, no DOM, runs in the browser and in Node |
| Build | `build.py` (Python 3, standard library only). It pastes the engine and part art into the template at the `/*ENGINE*/` marker |
| Saved data | Browser `localStorage`, key `cfmb.v1` (layout, owned counts, camera, zoom, mode) |
| Tests | Node (engine tests) and Python with Playwright driving Chrome or Chromium (UI tests) |
| Thumbnail tool | Node script, optional `rsvg-convert` for PNG output |

Runtime dependencies: none. Everything below is only for building and testing.

## Prerequisites
- A modern browser (Chrome, Edge, Firefox or Safari).
- Python 3.8 or newer, to build the page.
- Node.js 18 or newer, only for the engine tests and the thumbnail tool (developed on Node 22 and Python 3.13).
- For UI tests only: `pip install playwright`, then `playwright install chromium` (or point the tests at an installed Chrome).
- For PNG thumbnails only: `rsvg-convert` (on Debian or Ubuntu: `apt install librsvg2-bin`; on macOS: `brew install librsvg`).

## Folder layout
```
cf-map-builder/
  src/app.template.html   UI, styles and script. Contains the /*ENGINE*/ marker
  src/engine.js           Rules engine: catalog, placement checks, cascade, print list
  src/thumbs.js           Part art and thumbnails, shared curved-shape geometry
  build.py                Builds dist/map-builder.html
  dist/map-builder.html   The finished page (checked in so you can open it straight away)
  tools/build_assets.js   Writes part thumbnails to assets/thumbs/
  assets/thumbs/          Generated SVG and PNG thumbnails, sprite.svg, manifest.json, sheet.html
  tests/                  Engine tests (Node) and UI tests (Python and Playwright)
  screenshots/            Reference images
  README.md               Feature notes, code map, parts by group
```

## Build and run
1. Unzip `cf-map-builder-source.zip` and open a terminal in `cf-map-builder/`.
2. Build: `python3 build.py`. It prints `built dist/map-builder.html`.
3. Run: open `dist/map-builder.html` in a browser (double-click it, or drag it into a window). Opening it from disk is fine. If you prefer a local address: `python3 -m http.server 8000`, then browse to `http://localhost:8000/dist/map-builder.html`.
4. After any edit to `src/`, run `python3 build.py` again and refresh the browser. Never edit `dist/map-builder.html` by hand; it is overwritten by the build.

Layouts are saved in the browser for that file location (the origin), so a layout made from `file://` is not visible from `http://localhost`. To start fresh, clear the site data or use the Clear board button in the toolbar.

## Tests
Engine rules (fast, no browser):
```
node tests/test_engine.js
```
Prints one line per check and ends with `ALL PASSED (incl. round)`. It exits with a non-zero code if anything fails.

UI tests (each file opens `dist/map-builder.html` in a headless browser):
```
pip install playwright && playwright install chromium
python3 tests/ui_test.py
```
Each UI test prints its checks and a final `ERRORS: []` line. Files: `ui_test` (basics), `iso_test`, `order_test` (isometric depth order, 40 camera angles), `drag_test`, `area_fill_test`, `edit_session_test`, `sel_test` (tile selection and bulk remove), `corner_test`, `half_wall_test`, `round_test`, `round_ui_test`, `grid8_test`, `menu_test`, `tb_test`, `floor_widget_test`, `modes_test`, `zoom_test`. They exercise the page through the test hook `window.__cf` at the bottom of the template (state, view and place helpers). Run `python3 build.py` first so `dist/` is current.

Notes when running the UI tests:
- To use a Chrome you already have, add `executable_path='/path/to/chrome'` to the `chromium.launch(...)` call at the top of a test.
- On Linux in a container add `--no-sandbox` (already in the launch arguments).
- Some part buttons are far down the page, so tests click them with `locator(...).dispatch_event('click')` instead of `.click()`. Do the same in new tests. Corner and half-wall targets are L-shaped, so click those with `dispatch_event` too.
- Clicking a part that is already selected counts as the green check, so a test should not re-click the same part.

## Regenerating thumbnails
```
node tools/build_assets.js            # writes assets/thumbs/
node tools/build_assets.js ./out      # or to another folder
```
It writes `iso/*.svg` and `top/*.svg` for every catalog part, `png/` versions at 256 px if `rsvg-convert` is installed, `sprite.svg`, `manifest.json` and a contact sheet `sheet.html`. New catalog parts are picked up automatically.

## Where to change things
- **Add or change a part:** the `add(...)` calls in `src/engine.js` (id, name, kind, kit, art key, extras such as `corner`, `half`, `round`, `clips`). Then give it art in `src/thumbs.js` (`topperArt` for a topper, a `model...` function for anything else; `modelPart` picks one). The parts list picks it up by name.
- **Placement rules:** `check()` in `src/engine.js`. Removal and cascade are `remove()` and `prune()`. The print list is `bom()`.
- **Parts list groups:** `PART_GROUPS` in the template (a part goes under the first of Riser, Topper, Wall, Stairs, Booster Ring that appears in its name; otherwise Other).
- **Zoom levels:** `ZOOMS` and `ZDEF` in the template.
- **Grid size:** `GRID` in the engine (8 gives the 48 inch by 48 inch board).
- **Isometric look:** the `H_*` and `T_*` height constants and `wbox` / `boxSVG` in the template.
- **Code map:** the README has a short map of the template's sections.

## Troubleshooting
- Blank page or no parts list: open the browser console. A syntax error in `src/` shows there. Rebuild with `python3 build.py`.
- Old layout shows after an upgrade: saved layouts are padded to the current board size automatically. To reset, clear site data for the page.
- A UI test times out on a click: use `dispatch_event('click')` (see the notes above), and make sure `dist/` was rebuilt.
- PNG thumbnails missing: install `rsvg-convert`; the SVGs are always written.
- Git: no repository is set up in the archive. A GitHub repo exists on the user's side but has not been connected yet.

## Known limits
- One floor only in the interface (the engine supports several).
- Several of the openLOCK clip counts are assumptions, listed in the project doc.
- 3x zoom was removed for speed. The zoom range is 0.5x to 2x.
