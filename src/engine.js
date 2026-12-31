// ===== City Foundations rules engine (UI-independent) =====
//
// This file knows the kit and the stacking rules, and nothing about the screen. It runs in the page
// (build.py pastes it into the HTML) and in Node (tests, tools/build_assets.js).
//
// DATA MODEL
//   state = { levels: [ floor, ... ] }            the UI shows floor 1 only; the rules already handle more
//   floor = { cells: [row][col] -> {riser, cap, rr?}, riser = a catalog id or null; rr = which corner a Corner Riser Round curves
//             walls: { 'row,col,side': partId } } cap   = {id, rot} (a topper or booster ring) or null
//   side codes for walls:  N E S W        a 6in wall or stairs on one face of a riser
//                          Na Nb Ea Eb..  a 3in wall on one half of a face (a = west/north half)
//                          Nba Eba ..     a 6in wall across the joint to the next riser (east for N/S faces, south for E/W):
//                                         half b of this riser's face and half a of the next one's
//                          NE SE SW NW    a corner piece on a riser corner, using the two faces there. The Square Corner Inner is
//                                         the exception: it is stored on the EMPTY cell whose corner it fills, and clips to the
//                                         two risers next to that cell
//   loc   = a pointer to one placed item: {t:'riser'|'cap'|'wall', L, r, c, side?}
//
// PUBLIC FUNCTIONS (all pure: they copy the state instead of changing it)
//   place(state, partId, target)  -> {ok, reason, state, removed}   try to place a part
//   remove(state, loc)            -> {state, removed}               remove one item (plus anything it held up)
//   check(state, loc)             -> reason string, or null if fine  the rules themselves
//   prune(state)                  -> list of removed descriptions    removes items whose support is gone
//   bom(state)                    -> {partId: count}                 everything to print, clips included
//   floorStatus(state, L)         -> {complete, missing[]}
//   rotate(state, L, r, c)        -> {ok, state, removed}   quarter-turn a topper, or a Corner Riser Round with its cap
//   normalize(state)              fit a saved or pasted state to the current grid size
//
// Rows run A..H top to bottom and columns 1..8 left to right (see cellName); r and c are 0-based.
const GRID = 8;                       // 8x8 risers = 48" x 48" (6" per riser)
const RISER_IN = 6, BOARD_IN = GRID * RISER_IN;
// The four faces of a riser, and the [row, col] step to the neighbouring cell across each face.
const SIDES = ['N', 'E', 'S', 'W'];
// Corner pieces sit on a riser corner and occupy the two wall faces that meet there.
const CORNERS = { NE: ['N', 'E'], SE: ['S', 'E'], SW: ['S', 'W'], NW: ['N', 'W'] };
const CLIPS_PER_HALF = 1;             // measured: the 3in wall's STL file has one clip slot
const CLIPS_PER_CORNER = 2;           // one per leg: measured on the Square Corner Outer's STL file; the Inner is identical (confirmed by the project owner, 2026-12-23)
const CLIPS_PER_ROUND_CORNER = 2;     // one near each end: measured on its STL file
// A 3in wall takes half a face: sides 'Na','Nb','Ea',... (a = west half of N/S faces, north half of E/W faces).
const facesOf = sd => CORNERS[sd] || [sd[0]];
// Corner names in the order a Corner Riser Round's rotation steps through them (clockwise).
const ROUND_CORNER = ['NE', 'SE', 'SW', 'NW'];
const isRotatable = p => p.kind === 'topper' || !!p.round || !!p.fill;   // parts that can be turned
const DELTA = { N: [-1, 0], E: [0, 1], S: [1, 0], W: [0, -1] };
const OPP = { N: 'S', E: 'W', S: 'N', W: 'E' };
const isJoint = sd => sd.length === 3;                         // 'Nba' ...: a 6in wall across the joint between two risers
const JOINT_STEP = { N: [0, 1], S: [0, 1], E: [1, 0], W: [1, 0] };   // from the riser the wall is stored on to the other one
const jointName = (r, c, sd) => sd[0] + ' face, across ' + cellName(r, c) + '-' + cellName(r + JOINT_STEP[sd[0]][0], c + JOINT_STEP[sd[0]][1]);
const halfToward = d => (d === 'N' || d === 'W' ? 'a' : 'b');   // the half of a face that lies towards direction d
// The riser half-faces a wall part uses (a square corner's legs take 3in, so half a face each) when stored at (r, c, side), as [row, col, half] with half = 'Na', 'Nb', 'Ea' ...
function partSlots(p, r, c, side) {
  const cn = CORNERS[side];
  if (isJoint(side)) return [[r, c, side[0] + 'b'], [r + JOINT_STEP[side[0]][0], c + JOINT_STEP[side[0]][1], side[0] + 'a']];
  if (!cn) return (side.length === 2 ? [side] : [side + 'a', side + 'b']).map(s => [r, c, s]);
  const whole = p.round || p.edge, [v, h] = cn;
  const leg = (row, col, face, end) => whole ? [[row, col, face + 'a'], [row, col, face + 'b']] : [[row, col, face + halfToward(end)]];
  if (p.inner) return [[v, h], [h, v]].flatMap(([d, end]) => leg(r + DELTA[d][0], c + DELTA[d][1], OPP[d], end));
  return leg(r, c, v, h).concat(leg(r, c, h, v));
}
// Keys of the walls that use half-face 'half' of the riser at (r, c), including an Inner corner standing in the cell next to it
// and a 6in wall that crosses the joint from the riser before it.
function wallsUsing(lv, r, c, half) {
  const f = half[0], cs = Object.keys(CORNERS), nr = r + DELTA[f][0], nc = c + DELTA[f][1];
  const own = [half, f].concat(cs.filter(k => CORNERS[k].includes(f))).map(sd => [r, c, sd]).concat([half[1] === 'b' ? [r, c, f + 'ba'] : [r - JOINT_STEP[f][0], c - JOINT_STEP[f][1], f + 'ba']]);
  const next = cs.filter(k => CORNERS[k].includes(OPP[f])).map(sd => [nr, nc, sd]);
  return own.concat(next).filter(([wr, wc, sd]) => {
    const id = lv.walls[wallKey(wr, wc, sd)];
    return id && partSlots(CATALOG[id], wr, wc, sd).some(s => s[0] === r && s[1] === c && s[2] === half);
  }).map(q => wallKey(q[0], q[1], q[2]));
}
// Keys of the walls that clip to the riser at (r, c) but are stored on another cell: Inner corners (on the empty cells
// beside it) and 6in walls across a joint (on the riser before it).
function wallsNextDoor(lv, r, c) {
  const joints = SIDES.map(f => wallKey(r - JOINT_STEP[f][0], c - JOINT_STEP[f][1], f + 'ba')).filter(k => lv.walls[k]);
  return joints.concat(SIDES.flatMap(f => { const nr = r + DELTA[f][0], nc = c + DELTA[f][1];
    return Object.keys(CORNERS).filter(k => CORNERS[k].includes(OPP[f])).map(k => wallKey(nr, nc, k)).filter(k => lv.walls[k] && CATALOG[lv.walls[k]].inner); }));
}
// Clip counts. These are ASSUMPTIONS read from the assembly pages; verify them against the printed kit.
const CLIPS_PER_RISER_JOINT = 2;      // openLOCK clips per riser<->riser shared edge (read from CF2 assembly page)
const CLIPS_PER_WALL = 2;             // openLOCK clips per retaining wall (read from CF2 assembly page)

// Which kit a part comes from. Shown in the parts list and the CSV export.
const SRC = { CF1: 'CF1', CF2: 'CF2', EXP: 'CF2 Exp' };

// kind: riser | topper | booster | wall.  glyph = how the UI draws it.
// The catalog of every part the tool knows. add() registers one; ids are used everywhere else
// (saved layouts, the print list, thumbnails), so never rename an id that has been released.
const CATALOG = {};
function add(id, name, kind, src, glyph, extra) { CATALOG[id] = Object.assign({ id, name, kind, src: [].concat(src), glyph }, extra || {}); }

// --- Risers
add('riser4', '4 Way Riser 6x6', 'riser', [SRC.CF1, SRC.CF2], 'riser4', { slots: true });   // slots: has openLOCK wall slots
add('riserBoard', 'Board Level Riser', 'riser', SRC.CF2, 'riserBoard');
// Round corner parts (Expansion kit). A Corner Riser Round has one rounded corner; its rotation (cell.rr) says which:
// 0 = NE, 1 = SE, 2 = SW, 3 = NW (clockwise). Round toppers and the Corner Booster Ring must be turned to match it.
add('riserRound', 'Corner Riser Round 6x6', 'riser', SRC.EXP, 'riserRound', { slots: true, round: true });
// --- Booster rings (prerequisite for stacking a riser on a riser)
add('booster', 'Booster Ring', 'booster', SRC.CF2, 'booster');
add('booster2', '2 Peg Booster Ring', 'booster', SRC.EXP, 'booster2', { pegs: 2 });   // square ring with two pegs; for pieces that lack slots
add('boosterRound', 'Corner Booster Ring', 'booster', SRC.EXP, 'boosterRound', { round: true });
// Square rings with a stone-filled corner, for putting a corner riser on top of a square riser.
add('boosterCornerCobble', 'Corner Booster Ring Cobblestones', 'booster', SRC.EXP, 'boosterFill', { fill: 'cobble' });
add('boosterCornerFlag', 'Corner Booster Ring Flagstones', 'booster', SRC.EXP, 'boosterFill', { fill: 'flag' });
// --- Toppers: CF1
['01', '02', '03', '04', '05'].forEach(n => add('cf1Top' + n, '6″ Topper ' + n, 'topper', SRC.CF1, 'cobble', { seed: +n }));
// --- Toppers: CF2
['01', '02', '03', '04'].forEach(n => add('cobble' + n, 'Cobblestone Topper ' + n, 'topper', SRC.CF2, 'cobble', { seed: +n + 5 }));
add('cobbleAnchor', 'Cobblestone Topper Anchor', 'topper', SRC.CF2, 'anchor');
add('cobbleSkull', 'Cobblestone Topper Skull', 'topper', SRC.CF2, 'skull');
add('cobbleStar', 'Cobblestone Topper Star', 'topper', SRC.CF2, 'star');
add('cobbleDrain', 'Cobblestone Topper Drain', 'topper', SRC.CF2, 'drain');
add('cobbleGrate', 'Cobblestone Topper Grate', 'topper', SRC.CF2, 'grate');
['01', '02', '03'].forEach(n => add('planks' + n, 'Planks Topper ' + n, 'topper', SRC.CF2, 'planks', { seed: +n }));
['01', '02', '03'].forEach(n => add('streetS' + n, 'Street Topper Straight ' + n, 'topper', SRC.CF2, 'streetS', { seed: +n }));
add('streetCorner', 'Street Topper Corner', 'topper', SRC.CF2, 'streetC');
add('streetT', 'Street Topper T', 'topper', SRC.CF2, 'streetT');
add('streetX', 'Street Topper X', 'topper', SRC.CF2, 'streetX');
add('cobbleRound', 'Round Corner Cobblestone Topper', 'topper', SRC.EXP, 'cobbleRound', { round: true, seed: 4 });
add('boardRound', 'Round Corner Boardwalk Topper', 'topper', SRC.EXP, 'boardRound', { round: true, seed: 5 });
// --- Toppers: Expansion (simple single-cell ones only)
add('blank', 'Blank Topper', 'topper', SRC.EXP, 'blank');
// Blank Topper Corner: a blank topper with one rounded corner, so it goes on a Corner Riser Round like the other round toppers.
add('blankCorner', 'Blank Topper Corner', 'topper', SRC.EXP, 'blankRound', { round: true, seed: 1 });
add('streetEnd', 'Street Topper End', 'topper', SRC.EXP, 'streetEnd');
add('streetSnd', 'Street Topper Straight (no debris)', 'topper', SRC.EXP, 'streetS');
add('pathS', 'Straight Single Footpath', 'topper', SRC.EXP, 'pathS');
add('pathInner', 'Inner Corner Single Footpath', 'topper', SRC.EXP, 'pathC');
add('pathOuter', 'Outer Corner Single Footpath', 'topper', SRC.EXP, 'pathC');
add('pathT', 'Street Topper T Single Footpath', 'topper', SRC.EXP, 'pathT');
// --- Retaining walls (edge pieces, need a 4 Way Riser)
add('wallCF1', '6″ Retaining Wall', 'wall', SRC.CF1, 'wall', { label: '' });
add('wallDrain', '6″ Retaining Wall Drain', 'wall', SRC.CF1, 'wallDrain');
add('wallStairsCF1', '6″ Stairs', 'wall', SRC.CF1, 'wallStairs');
['01', '02', '03', '04', '05'].forEach(n => add('wall' + n, '6″ Retaining Wall ' + n, 'wall', SRC.CF2, 'wall', { label: n }));
add('wall3', '3″ Retaining Wall', 'wall', [SRC.CF1, SRC.CF2], 'wall', { half: true, clips: CLIPS_PER_HALF, label: '' });
add('wall3T', '3″ Transition Wall', 'wall', SRC.CF2, 'wall', { half: true, clips: CLIPS_PER_HALF, label: 'T' });
add('wall06', '6″ Retaining Wall 06 (pipes)', 'wall', SRC.CF2, 'wallDrain', { adds: [{ id: 'pipe', n: 2 }] });
add('wallTrans', '6″ Transition Wall', 'wall', SRC.CF2, 'wall', { label: 'T' });
add('wallStair', '6″ Stair Wall', 'wall', SRC.CF2, 'wallStairs');
add('cornerInner', 'Square Corner Inner', 'wall', [SRC.CF1, SRC.CF2], 'cornerIn', { corner: true, inner: true, clips: CLIPS_PER_CORNER });
// The Round Corner Wall follows the curve of a Corner Riser Round (placed at its rounded corner, like a corner piece).
add('wallRound', 'Round Corner Wall', 'wall', SRC.EXP, 'wallRound', { corner: true, round: true, clips: CLIPS_PER_ROUND_CORNER });
add('cornerOuter', 'Square Corner Outer', 'wall', [SRC.CF1, SRC.CF2], 'cornerOut', { corner: true, clips: CLIPS_PER_CORNER });
// --- Board Edging (CF2 misc): a low strip that finishes the outside edge of a board. No openLOCK slots, so it fits a Board Level Riser too.
add('edgeStraight', 'Board Edging Straight', 'wall', SRC.CF2, 'edgeStraight', { edge: true, clips: 0 });
add('edgeCorner', 'Board Edging Corner', 'wall', SRC.CF2, 'edgeCorner', { edge: true, corner: true, clips: 0 });
// --- Accessory parts that are printed but not placed
CATALOG.pipe = { id: 'pipe', name: 'Pipe (for Wall 06)', kind: 'accessory', src: [SRC.CF2] };
CATALOG.clip = { id: 'clip', name: 'openLOCK Clip', kind: 'accessory', src: [SRC.CF1, SRC.CF2] };

// 'cap' items are the things that sit on top of a riser: toppers and booster rings.
const isCap = id => CATALOG[id].kind === 'topper' || CATALOG[id].kind === 'booster';

// One floor with no risers, caps or walls.
function emptyLevel() {
  return { cells: Array.from({ length: GRID }, () => Array.from({ length: GRID }, () => ({ riser: null, cap: null }))), walls: {} };
}
// Fit a saved/imported state to the current GRID: pads with empty cells, drops anything outside the board.
function normalize(s) {
  s.levels.forEach(lv => {
    const cells = Array.from({ length: GRID }, (_, r) => Array.from({ length: GRID }, (_, c) => (lv.cells[r] && lv.cells[r][c]) || { riser: null, cap: null }));
    lv.cells = cells;
    Object.keys(lv.walls || {}).forEach(k => { const [r, c] = k.split(',').map(Number); if (r >= GRID || c >= GRID) delete lv.walls[k]; });
    lv.walls = lv.walls || {};
  });
  return s;
}
function newState(levels) { return { levels: Array.from({ length: levels || 1 }, emptyLevel) }; }
// Deep copy. Every public function works on a copy so callers can keep their old state for undo.
const clone = s => JSON.parse(JSON.stringify(s));
// True when (r, c) is on the board.
const inBounds = (r, c) => r >= 0 && c >= 0 && r < GRID && c < GRID;
// Key used in floor.walls. 'side' is any of the codes listed in the header (N, Na, NE ...).
const wallKey = (r, c, side) => r + ',' + c + ',' + side;
const cellName = (r, c) => String.fromCharCode(65 + r) + (c + 1);   // A1..H8

// THE RULES. Returns null if the item at 'loc' is allowed, otherwise a short reason the UI shows to the user.
// It is called after an item has been put into a copy of the state, and again by prune() for every item, so a
// rule only has to describe what the item itself needs.
// The flight of a 6in Stair Wall sticks out .63 of a tile (measured on the part), over the middle half of its wall: [x0, y0, x1, y1] on the board.
const STAIR_OUT = .63, STAIRS_MEET = 'Its stairs would run into';
function stairFlight(r, c, side) {
  const f = side[0], o = isJoint(side) ? .5 : 0;
  if (f === 'N' || f === 'S') return [c + o + .25, f === 'S' ? r + 1 : r - STAIR_OUT, c + o + .75, f === 'S' ? r + 1 + STAIR_OUT : r];
  return [f === 'E' ? c + 1 : c - STAIR_OUT, r + o + .25, f === 'E' ? c + 1 + STAIR_OUT : c, r + o + .75];
}
function check(state, loc) {
  const lv = state.levels[loc.L], cell = lv.cells[loc.r][loc.c];
  // Risers: floor 1 sits on the board; a riser on a higher floor needs a Booster Ring on the riser below it.
  if (loc.t === 'riser') {
    if (!cell.riser) return null;
    if (loc.L > 0) {
      const below = state.levels[loc.L - 1].cells[loc.r][loc.c];
      if (!below.riser) return 'Nothing to stack on: no riser below on floor ' + loc.L;
      if (!below.cap || CATALOG[below.cap.id].kind !== 'booster')
        return 'Stacking a riser needs a Booster Ring on the riser below (floor ' + loc.L + ')';
    }
    return null;
  }
  if (loc.t === 'cap') {
    // Toppers and booster rings only need a riser under them.
    if (!cell.cap) return null;
    if (!cell.riser) return 'Toppers and Booster Rings sit on a riser: place a riser here first';
    const cp = CATALOG[cell.cap.id], onRound = cell.riser === 'riserRound';
    if (cp.round && !onRound) return cp.name + ' needs a Corner Riser Round under it';
    if (onRound && !cp.round) return 'A Corner Riser Round takes the round corner toppers and the Corner Booster Ring, not ' + cp.name;
    if (onRound && cell.cap.rot !== (cell.rr || 0)) return 'Turn it to match the riser\'s rounded corner';
    return null;
  }
  if (loc.t === 'wall') {
    // Walls, corners and 3in walls. They clip into the openLOCK slots of a 4 Way Riser (the Board Level Riser has none),
    // the faces they use must have no riser against them, and no two items may share half of a face.
    if (!lv.walls[wallKey(loc.r, loc.c, loc.side)]) return null;
    const wp = CATALOG[lv.walls[wallKey(loc.r, loc.c, loc.side)]], rc = cell.riser === 'riserRound' ? ROUND_CORNER[(cell.rr || 0) % 4] : null;
    if (wp.edge) {   // Board Edging needs only a square riser (4 Way or Board Level); it has no clips
      if (!cell.riser) return 'Board Edging sits against a riser: place one here first';
      if (cell.riser === 'riserRound') return 'Board Edging fits square risers, not a Corner Riser Round';
    } else if (wp.inner) {   // Square Corner Inner: stands in an empty cell, in the angle between the two risers it clips to
      if (cell.riser) return 'The Square Corner Inner goes in an empty cell, in the angle between two risers';
      for (const d of CORNERS[loc.side] || []) {
        const nr = loc.r + DELTA[d][0], nc = loc.c + DELTA[d][1], n = inBounds(nr, nc) ? lv.cells[nr][nc] : null;
        if (!n || !n.riser) return 'The Square Corner Inner needs a riser on both sides of an inside corner: there is none on the ' + d + ' side';
        if (!CATALOG[n.riser].slots) return 'Retaining walls clip into the openLOCK slots of a 4 Way Riser (the Board Level Riser at ' + cellName(nr, nc) + ' has none)';
        if (n.riser === 'riserRound' && ROUND_CORNER[(n.rr || 0) % 4].includes(OPP[d])) return 'The ' + OPP[d] + ' face of the Corner Riser Round at ' + cellName(nr, nc) + ' curves, so the corner has nothing flat to clip to';
      }
    } else if (!cell.riser || !CATALOG[cell.riser].slots) return 'Retaining walls clip into the openLOCK slots of a 4 Way Riser' + (cell.riser ? ' (Board Level Riser has none)' : ': place one here first');
    if (isJoint(loc.side)) {   // across a joint: the next riser must be there too, with slots, and flat and free on the same side
      if (wp.corner || wp.half || wp.edge) return wp.name + ' does not go across a joint';
      const f = loc.side[0], jr = loc.r + JOINT_STEP[f][0], jc = loc.c + JOINT_STEP[f][1], n = inBounds(jr, jc) ? lv.cells[jr][jc] : null, br = jr + DELTA[f][0], bc = jc + DELTA[f][1];
      if (!n || !n.riser) return 'Crossing a joint needs a second riser beside this one';
      if (!CATALOG[n.riser].slots) return 'Retaining walls clip into the openLOCK slots of a 4 Way Riser (the Board Level Riser at ' + cellName(jr, jc) + ' has none)';
      if (n.riser === 'riserRound' && ROUND_CORNER[(n.rr || 0) % 4].includes(f)) return 'The ' + f + ' face of the Corner Riser Round at ' + cellName(jr, jc) + ' curves, so the wall cannot cross onto it';
      if (inBounds(br, bc) && lv.cells[br][bc].riser) return 'That face is blocked: the neighbouring riser (' + cellName(br, bc) + ') sits against the ' + f + ' side of ' + cellName(jr, jc);
    }
    if (wp.round && loc.side !== rc) return 'The Round Corner Wall fits only on the rounded corner of a Corner Riser Round';
    if (rc && !wp.round) for (const f of facesOf(loc.side)) if (rc.includes(f)) return 'The ' + f + ' face curves on this Corner Riser Round: use its straight faces, or the Round Corner Wall at the corner';
    if (!wp.inner) for (const f of facesOf(loc.side)) {
      const [dr, dc] = DELTA[f], nr = loc.r + dr, nc = loc.c + dc;
      if (inBounds(nr, nc) && lv.cells[nr][nc].riser) return 'That face is blocked: the neighbouring riser (' + cellName(nr, nc) + ') sits against the ' + f + ' side';
    }
    if (wp.corner && !wp.round && !wp.edge && !wp.inner) {   // Square Corner Outer: its corner block needs the tile diagonally opposite free
      const [v, h] = CORNERS[loc.side], xr = loc.r + DELTA[v][0], xc = loc.c + DELTA[h][1], x = inBounds(xr, xc) ? lv.cells[xr][xc] : null;
      const curvesAway = x && x.riser === 'riserRound' && ROUND_CORNER[(x.rr || 0) % 4] === OPP[v] + OPP[h];   // a rounded corner leaves room
      if (x && x.riser && !curvesAway) return 'It would collide with the riser on ' + cellName(xr, xc) + ', which touches this corner diagonally';
    }
    const me = wallKey(loc.r, loc.c, loc.side);
    for (const [r, c, half] of partSlots(wp, loc.r, loc.c, loc.side)) {   // each face has two halves, and each half holds one part
      const k = wallsUsing(lv, r, c, half).find(x => x !== me);
      if (k) return 'The ' + half[0] + ' face' + (wp.inner || isJoint(loc.side) ? ' of ' + cellName(r, c) : '') + ' is already taken by ' + CATALOG[lv.walls[k]].name + ' (' + sideName(k) + ')';
      if (!wp.edge && !wp.inner) {   // two walls at an inside corner would need the same space
        const f = half[0], e = half[1] === 'a' ? (f === 'N' || f === 'S' ? 'W' : 'N') : (f === 'N' || f === 'S' ? 'E' : 'S');
        const qr = r + DELTA[f][0] + DELTA[e][0], qc = c + DELTA[f][1] + DELTA[e][1];
        if (inBounds(qr, qc) && lv.cells[qr][qc].riser) {
          const o = wallsUsing(lv, qr, qc, OPP[e] + halfToward(OPP[f])).find(x => { const p = CATALOG[lv.walls[x]]; return !p.edge && !p.inner; });
          if (o) return 'It would collide with ' + CATALOG[lv.walls[o]].name + ' on ' + cellName(qr, qc) + ' at the inside corner: use a Square Corner Inner there, or leave one side bare';
        }
      }
    }
    if (wp.id === 'wallStair') {   // two flights facing each other across one tile need 1.26 tiles (from the part's measured size)
      const a = stairFlight(loc.r, loc.c, loc.side), E = 1e-6;
      const o = Object.keys(lv.walls).find(k => { if (k === me || lv.walls[k] !== 'wallStair') return false; const [r, c, sd] = k.split(','), b = stairFlight(+r, +c, sd); return a[0] < b[2] - E && b[0] < a[2] - E && a[1] < b[3] - E && b[1] < a[3] - E; });
      if (o) { const [r, c] = o.split(','); return STAIRS_MEET + ' the stairs of the ' + wp.name + ' on ' + cellName(+r, +c) + ' (' + sideName(o) + '): they need more than one tile between them'; }
    }
    return null;
  }
  return null;
}

// Every placed item on every floor as a loc. prune() walks this list to re-check the whole board.
function allLocs(state) {
  const out = [];
  state.levels.forEach((lv, L) => {
    for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
      const cell = lv.cells[r][c];
      if (cell.riser) out.push({ t: 'riser', L, r, c });
      if (cell.cap) out.push({ t: 'cap', L, r, c });
    }
    Object.keys(lv.walls).forEach(k => { const [r, c, side] = k.split(','); out.push({ t: 'wall', L, r: +r, c: +c, side }); });
  });
  return out;
}
// The side part of a wall key, spelled out when the wall crosses a joint.
function sideName(key) { const [r, c, sd] = key.split(','); return isJoint(sd) ? jointName(+r, +c, sd) : sd; }
// Human-readable name of a placed item, for 'also removed' notices.
function describe(state, loc) {
  const lv = state.levels[loc.L], cell = lv.cells[loc.r][loc.c];
  const id = loc.t === 'riser' ? cell.riser : loc.t === 'cap' ? cell.cap.id : lv.walls[wallKey(loc.r, loc.c, loc.side)];
  return CATALOG[id].name + ' @ ' + cellName(loc.r, loc.c) + (loc.side ? ' ' + sideName(wallKey(loc.r, loc.c, loc.side)) : '') + (state.levels.length > 1 ? ' (floor ' + (loc.L + 1) + ')' : '');
}
// Delete one item from the state (no cascade; remove() and prune() add that).
function removeAt(state, loc) {
  const lv = state.levels[loc.L], cell = lv.cells[loc.r][loc.c];
  if (loc.t === 'riser') cell.riser = null; else if (loc.t === 'cap') cell.cap = null; else delete lv.walls[wallKey(loc.r, loc.c, loc.side)];
}
// Remove anything whose prerequisites vanished (cascade).  Returns descriptions of what was removed.
function prune(state) {
  const removed = [];
  for (let guard = 0; guard < 200; guard++) {
    let changed = false;
    for (const loc of allLocs(state)) {
      if (check(state, loc)) { removed.push(describe(state, loc)); removeAt(state, loc); changed = true; }
    }
    if (!changed) break;
  }
  return removed;
}
// Place a part. target: {L,r,c,side?,rot?}. Returns {ok, reason, state, removed}
// Placing a part may remove other items. Example: a riser added next to a wall blocks that wall's face, so
// the wall is removed and reported in 'removed'.
function place(state, partId, target) {
  const p = CATALOG[partId], s = clone(state), lv = s.levels[target.L];
  if (!lv || !inBounds(target.r, target.c)) return { ok: false, reason: 'Out of bounds' };
  const cell = lv.cells[target.r][target.c];
  let loc;
  if (p.kind === 'riser') { cell.riser = partId; if (p.round) cell.rr = (target.rot || 0) % 4; else delete cell.rr; loc = { t: 'riser', L: target.L, r: target.r, c: target.c }; }
  else if (p.kind === 'topper' || p.kind === 'booster') { cell.cap = { id: partId, rot: p.round && cell.riser === 'riserRound' ? (cell.rr || 0) : (target.rot || 0) }; /* round parts follow the riser's turn */ loc = { t: 'cap', L: target.L, r: target.r, c: target.c }; }
  else if (p.kind === 'wall') { lv.walls[wallKey(target.r, target.c, target.side)] = partId; loc = { t: 'wall', L: target.L, r: target.r, c: target.c, side: target.side }; }
  else return { ok: false, reason: 'Not a placeable part' };
  const reason = check(s, loc);
  if (reason) return { ok: false, reason };
  return { ok: true, state: s, removed: prune(s) };
}
// Remove an item, then prune anything that was relying on it (a riser takes its topper and walls with it).
// Turn the item on a cell by a quarter turn. On a Corner Riser Round the riser turns and takes its round topper or
// booster with it; walls that no longer fit (the curve moved) are removed by the cascade. Otherwise turns the topper.
function rotate(state, L, r, c) {
  const s = clone(state), cell = s.levels[L].cells[r][c];
  if (cell.riser === 'riserRound') {
    cell.rr = ((cell.rr || 0) + 1) % 4;
    if (cell.cap && CATALOG[cell.cap.id].round) cell.cap.rot = cell.rr;
  } else if (cell.cap && isRotatable(CATALOG[cell.cap.id])) cell.cap.rot = (cell.cap.rot + 1) % 4;
  else return { ok: false, state, removed: [] };
  return { ok: true, state: s, removed: prune(s) };
}
function remove(state, loc) { const s = clone(state); removeAt(s, loc); return { state: s, removed: prune(s) }; }

// Do two risers side by side clip together? Tall ones do, and so do two Board Level
// Risers (CF2 manual p. 17, confirmed by Pheep 2026-12-24). A tall riser next to a Board Level Riser is not counted: no manual shows it.
const risersClip = (a, b) => !!a && !!b && (CATALOG[a].slots && CATALOG[b].slots || a === 'riserBoard' && b === 'riserBoard');
// Clips where cell a meets cell b on a's face f ('E' or 'S'): one per 3in half. A curved face of a Corner Riser Round has a slot only on the
// half away from the curve (measured on its STL file).
const slotHalves = (cell, f) => { const rc = cell.riser === 'riserRound' ? ROUND_CORNER[(cell.rr || 0) % 4] : ''; return rc.includes(f) ? [halfToward(OPP[rc.replace(f, '')])] : ['a', 'b']; };
const jointClips = (a, b, f) => risersClip(a.riser, b.riser) ? slotHalves(a, f).filter(h => slotHalves(b, OPP[f]).includes(h)).length : 0;
// Bill of materials: counts of every printed part, including clips and pipes.
function bom(state) {
  const n = {}, bump = (id, k) => { n[id] = (n[id] || 0) + (k == null ? 1 : k); };
  let jointClipCount = 0;
  state.levels.forEach(lv => {
    for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
      const cell = lv.cells[r][c];
      if (cell.riser) bump(cell.riser);
      if (cell.cap) bump(cell.cap.id);
      // riser<->riser joints: count each shared edge once (E and S neighbours)
      if (c + 1 < GRID) jointClipCount += jointClips(cell, lv.cells[r][c + 1], 'E');
      if (r + 1 < GRID) jointClipCount += jointClips(cell, lv.cells[r + 1][c], 'S');
    }
    Object.values(lv.walls).forEach(id => { bump(id); bump('clip', CATALOG[id].clips != null ? CATALOG[id].clips : CLIPS_PER_WALL); (CATALOG[id].adds || []).forEach(a => bump(a.id, a.n)); });
  });
  if (jointClipCount) bump('clip', jointClipCount);
  return n;
}
// Is floor L a complete playing surface? Every cell needs a riser plus a topper (or a booster ring, if it will be stacked on).
function floorStatus(state, L) {
  const lv = state.levels[L], missing = [];
  for (let r = 0; r < GRID; r++) for (let c = 0; c < GRID; c++) {
    const cell = lv.cells[r][c];
    if (!cell.riser) missing.push(cellName(r, c) + ': needs a riser');
    else if (!cell.cap) missing.push(cellName(r, c) + ': needs a topper');
  }
  return { complete: missing.length === 0, missing };
}

if (typeof module !== 'undefined') module.exports = { rotate, isRotatable, ROUND_CORNER, facesOf, partSlots, wallsNextDoor, isJoint, CORNERS, CLIPS_PER_CORNER, GRID, BOARD_IN, normalize, cellName, CATALOG, newState, place, remove, bom, floorStatus, check, prune, clone, wallKey, CLIPS_PER_RISER_JOINT, CLIPS_PER_WALL };
