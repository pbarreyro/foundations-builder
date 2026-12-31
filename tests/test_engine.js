const E = require('../src/engine.js');
let fails = 0;
const t = (name, cond) => { console.log((cond ? 'PASS ' : 'FAIL ') + name); if (!cond) fails++; };

let s = E.newState(2);
// 1. topper without riser rejected
let r = E.place(s, 'cobble01', { L: 0, r: 0, c: 0 });
t('topper needs riser', !r.ok && /riser/.test(r.reason));
// 2. wall without riser rejected
r = E.place(s, 'wall01', { L: 0, r: 0, c: 0, side: 'N' });
t('wall needs riser', !r.ok);
// 3. riser on floor 2 without booster rejected
r = E.place(s, 'riser4', { L: 1, r: 0, c: 0 });
t('floor-2 riser needs a riser below', !r.ok && /no riser below/.test(r.reason));

// build full floor 1
for (let i = 0; i < E.GRID; i++) for (let j = 0; j < E.GRID; j++) {
  r = E.place(s, 'riser4', { L: 0, r: i, c: j }); s = r.state;
}
t('floor incomplete without toppers', !E.floorStatus(s, 0).complete && E.floorStatus(s, 0).missing.length === E.GRID * E.GRID);
// walls: perimeter ok, interior blocked
r = E.place(s, 'wall01', { L: 0, r: 0, c: 0, side: 'N' }); t('perimeter wall ok', r.ok);
r = E.place(s, 'wall01', { L: 0, r: 1, c: 1, side: 'N' }); t('interior wall blocked by neighbour', !r.ok && /blocked/.test(r.reason));
// board-level riser cannot take walls
let s2 = E.place(s, 'riserBoard', { L: 0, r: 0, c: 1 }).state;
r = E.place(s2, 'wall02', { L: 0, r: 0, c: 1, side: 'N' }); t('board riser rejects walls', !r.ok && /Board Level/.test(r.reason));
// swapping to board riser cascades the wall away
s = E.place(s, 'wall02', { L: 0, r: 0, c: 1, side: 'N' }).state;
r = E.place(s, 'riserBoard', { L: 0, r: 0, c: 1 });
t('swap to board riser prunes wall', r.ok && r.removed.length === 1 && !r.state.levels[0].walls['0,1,N']);
// toppers everywhere -> complete
for (let i = 0; i < E.GRID; i++) for (let j = 0; j < E.GRID; j++) s = E.place(s, 'cobble01', { L: 0, r: i, c: j }).state;
t('floor complete', E.floorStatus(s, 0).complete);
// booster -> allows stacking; replacing booster with topper removes upper riser
s = E.place(s, 'booster', { L: 0, r: 1, c: 1 }).state;
r = E.place(s, 'riser4', { L: 1, r: 1, c: 1 }); t('riser stacks on booster', r.ok); s = r.state;
r = E.place(s, 'planks01', { L: 0, r: 1, c: 1 }); t('replacing booster cascades upper riser', r.ok && r.removed.length === 1 && !r.state.levels[1].cells[1][1].riser);
// removing riser cascades topper + walls
s = E.place(s, 'wall01', { L: 0, r: 0, c: 0, side: 'W' }).state;
r = E.remove(s, { t: 'riser', L: 0, r: 0, c: 0 });
t('removing riser removes topper and its wall', r.removed.length === 2);
let s5 = E.newState(2); s5 = E.place(s5,'riser4',{L:0,r:0,c:0}).state; s5 = E.place(s5,'cobble01',{L:0,r:0,c:0}).state;
r = E.place(s5,'riser4',{L:1,r:0,c:0}); t('floor-2 riser rejected when below has topper not booster', !r.ok && /Booster/.test(r.reason));
// new neighbour riser blocks existing wall (removing riser in 0,1 then re-adding)
let s3 = E.newState(1);
s3 = E.place(s3, 'riser4', { L: 0, r: 0, c: 0 }).state;
s3 = E.place(s3, 'wall01', { L: 0, r: 0, c: 0, side: 'E' }).state;
r = E.place(s3, 'riser4', { L: 0, r: 0, c: 1 });
t('adding neighbour prunes wall on abutting face', r.ok && r.removed.length === 1);
// BOM: full 3x3 of riser4, 12 interior joints, 2 walls (one wall06)
let s4 = E.newState(1);
for (let i = 0; i < E.GRID; i++) for (let j = 0; j < E.GRID; j++) s4 = E.place(s4, 'riser4', { L: 0, r: i, c: j }).state;
s4 = E.place(s4, 'wall06', { L: 0, r: 0, c: 0, side: 'N' }).state;
s4 = E.place(s4, 'wall01', { L: 0, r: 0, c: 1, side: 'N' }).state;
const b = E.bom(s4);
const G = E.GRID, joints = 2 * G * (G - 1);
t('BOM risers=GRID^2', b.riser4 === G * G);
t('BOM clips = joints*2 + 2 walls*2', b.clip === joints * 2 + 4);
t('BOM pipes=2', b.pipe === 2);
console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
// --- 8x8 board (48in x 48in)
t('grid is 8x8 = 48in', E.GRID === 8 && E.BOARD_IN === 48);
t('cell names run A1..H8', E.cellName(0, 0) === 'A1' && E.cellName(7, 7) === 'H8');
let s8 = E.place(E.newState(1), 'riser4', { L: 0, r: 7, c: 7 });
t('far corner riser placeable', s8.ok);
t('wall on far corner outer face ok', E.place(s8.state, 'wall01', { L: 0, r: 7, c: 7, side: 'S' }).ok);
t('off-board cell rejected', !E.place(E.newState(1), 'riser4', { L: 0, r: 8, c: 0 }).ok);
const old3 = { levels: [{ cells: [[{ riser: 'riser4', cap: null }, { riser: null, cap: null }, { riser: null, cap: null }], [], []], walls: { '0,0,N': 'wall01', '9,9,N': 'wall01' } }] };
const fit = E.normalize(JSON.parse(JSON.stringify(old3)));
t('old 3x3 save pads to 8x8, keeps contents', fit.levels[0].cells.length === 8 && fit.levels[0].cells[7].length === 8 && fit.levels[0].cells[0][0].riser === 'riser4' && fit.levels[0].walls['0,0,N'] === 'wall01');
t('normalize drops out-of-board walls', !('9,9,N' in fit.levels[0].walls));
// --- corner pieces
{ let c = E.place(E.newState(1), 'riser4', { L: 0, r: 2, c: 2 }).state;
  t('corner needs a 4 Way Riser', !E.place(E.newState(1), 'cornerOuter', { L: 0, r: 2, c: 2, side: 'NE' }).ok);
  const o = E.place(c, 'cornerOuter', { L: 0, r: 2, c: 2, side: 'NE' });
  t('corner places on a riser corner', o.ok);
  t('wall cannot take a face a corner uses', !E.place(o.state, 'wall01', { L: 0, r: 2, c: 2, side: 'N' }).ok && !E.place(o.state, 'wall01', { L: 0, r: 2, c: 2, side: 'E' }).ok);
  t('wall on a free face still ok', E.place(o.state, 'wall01', { L: 0, r: 2, c: 2, side: 'S' }).ok);
  t('a second corner fits beside the first', E.place(o.state, 'cornerOuter', { L: 0, r: 2, c: 2, side: 'SE' }).ok && E.place(o.state, 'cornerOuter', { L: 0, r: 2, c: 2, side: 'NW' }).ok);
  t('opposite corner ok', E.place(o.state, 'cornerOuter', { L: 0, r: 2, c: 2, side: 'SW' }).ok);
  t('corner blocked by a neighbouring riser', !E.place(E.place(c, 'riser4', { L: 0, r: 2, c: 3 }).state, 'cornerOuter', { L: 0, r: 2, c: 2, side: 'NE' }).ok);
  const nb = E.place(o.state, 'riser4', { L: 0, r: 2, c: 3 });
  t('adding a neighbour cascades the corner away', nb.ok && nb.removed.length === 1 && !Object.keys(nb.state.levels[0].walls).length);
  t('corner BOM = 1 part + 2 clips', E.bom(o.state).cornerOuter === 1 && E.bom(o.state).clip === 2);
  t('corner removable via remove()', !Object.keys(E.remove(o.state, { t: 'wall', L: 0, r: 2, c: 2, side: 'NE' }).state.levels[0].walls).length); }
// --- 3in walls (half faces)
{ let c = E.place(E.newState(1), 'riser4', { L: 0, r: 2, c: 2 }).state;
  const a = E.place(c, 'wall3', { L: 0, r: 2, c: 2, side: 'Na' });
  t('3in wall places on half a face', a.ok);
  t('second 3in wall takes the other half', E.place(a.state, 'wall3T', { L: 0, r: 2, c: 2, side: 'Nb' }).ok);
  t('same half swaps the part', E.place(a.state, 'wall3T', { L: 0, r: 2, c: 2, side: 'Na' }).state.levels[0].walls['2,2,Na'] === 'wall3T');
  t('6in wall rejected on a half-used face', !E.place(a.state, 'wall01', { L: 0, r: 2, c: 2, side: 'N' }).ok);
  const w6 = E.place(c, 'wall01', { L: 0, r: 2, c: 2, side: 'N' }).state;
  t('3in wall rejected on a 6in wall face', !E.place(w6, 'wall3', { L: 0, r: 2, c: 2, side: 'Nb' }).ok);
  const co = E.place(c, 'cornerOuter', { L: 0, r: 2, c: 2, side: 'NE' }).state;
  t('3in wall rejected under a corner, ok on a free face', !E.place(co, 'wall3', { L: 0, r: 2, c: 2, side: 'Ea' }).ok && E.place(co, 'wall3', { L: 0, r: 2, c: 2, side: 'Sa' }).ok);
  t('corner rejected over a 3in wall', !E.place(a.state, 'cornerOuter', { L: 0, r: 2, c: 2, side: 'NW' }).ok);
  const nb = E.place(a.state, 'riser4', { L: 0, r: 1, c: 2 });
  t('neighbour riser removes the 3in wall', nb.ok && nb.removed.length === 1);
  t('3in wall BOM = 1 clip', E.bom(a.state).wall3 === 1 && E.bom(a.state).clip === 1); }
// --- Square Corner Inner: an inside corner. Cell D4 (3,3) is empty; risers stand at C4 (north) and D3 (west)
function innerTests() {
  const T = (n, c) => t('inner: ' + n, c), put = (s, id, r, c, side, rot) => E.place(s, id, { L: 0, r, c, side, rot }), W = s => Object.keys(s.levels[0].walls);
  let two = put(put(E.newState(1), 'riser4', 2, 3).state, 'riser4', 3, 2).state;
  const i = put(two, 'cornerInner', 3, 3, 'NW');
  T('fits the angle between two risers', i.ok);
  T('takes 2 clips', E.bom(i.state).clip === 2 && E.bom(i.state).cornerInner === 1);
  T('refused at the other three corners of that cell', ['NE', 'SE', 'SW'].every(sd => !put(two, 'cornerInner', 3, 3, sd).ok));
  T('refused on a riser, at an outside corner', ['NE', 'SE', 'SW', 'NW'].every(sd => !put(two, 'cornerInner', 2, 3, sd).ok));
  T('refused at the edge of the board', !put(two, 'cornerInner', 0, 0, 'NW').ok);
  T('every direction works', [['NE', 2, 3, 3, 4], ['SE', 4, 3, 3, 4], ['SW', 4, 3, 3, 2], ['NW', 2, 3, 3, 2]].every(([sd, a, b, c, d]) => put(put(put(E.newState(1), 'riser4', a, b).state, 'riser4', c, d).state, 'cornerInner', 3, 3, sd).ok));
  T('refused beside a Board Level Riser', !put(put(two, 'riserBoard', 3, 2).state, 'cornerInner', 3, 3, 'NW').ok);
  T('a Board Level Riser swapped in removes it', put(i.state, 'riserBoard', 3, 2).removed.length === 1);
  T('refused on the curve of a round riser, fine on its straight side', !put(put(two, 'riserRound', 2, 3, undefined, 2).state, 'cornerInner', 3, 3, 'NW').ok && put(put(two, 'riserRound', 2, 3, undefined, 0).state, 'cornerInner', 3, 3, 'NW').ok);
  T('blocks a 6in wall on both faces it clips to', !put(i.state, 'wall01', 2, 3, 'S').ok && !put(i.state, 'wall01', 3, 2, 'E').ok);
  T('blocks the 3in halves it covers', !put(i.state, 'wall3', 2, 3, 'Sa').ok && !put(i.state, 'wall3', 3, 2, 'Ea').ok);
  T('refused where a wall already stands', !put(put(two, 'wall01', 2, 3, 'S').state, 'cornerInner', 3, 3, 'NW').ok);
  T('leaves the other faces alone', put(i.state, 'wall01', 2, 3, 'N').ok && put(i.state, 'wall01', 3, 2, 'W').ok);
  const fill = put(i.state, 'riser4', 3, 3);
  T('filling the cell removes it', fill.ok && fill.removed.length === 1 && !W(fill.state).length);
  T('removing either riser removes it', [[2, 3], [3, 2]].every(([r, c]) => !W(E.remove(i.state, { t: 'riser', L: 0, r, c }).state).length));
  T('wallsNextDoor finds it from both risers', [[2, 3], [3, 2]].every(([r, c]) => E.wallsNextDoor(i.state.levels[0], r, c).join() === '3,3,NW') && !E.wallsNextDoor(i.state.levels[0], 3, 3).length);
  const old = JSON.parse(JSON.stringify(two)); old.levels[0].walls['2,3,NE'] = 'cornerInner'; const gone = E.prune(old);
  T('an old save with one on an outside corner is cleaned up and reported', gone.length === 1 && /Square Corner Inner @ C4 NE/.test(gone[0]) && !W(old).length);
  return { put, two, i };
}
// 3in corner legs, and walls that would collide at an inside corner
{ const { put, two, i } = innerTests(), T = (n, c) => t('corner legs: ' + n, c);
  T('3in walls fit beside an inner corner', put(put(i.state, 'wall3', 2, 3, 'Sb').state, 'wall3', 3, 2, 'Eb').ok);
  // the layout on page 9 of the CF1 manual, less the stairs that cross the joint
  let s = put(put(E.newState(1), 'riser4', 3, 3).state, 'riser4', 3, 4).state; const o = put(s, 'cornerOuter', 3, 4, 'SE');
  T('3in wall fits beside an outer corner, on both faces', put(o.state, 'wall3', 3, 4, 'Ea').ok && put(o.state, 'wall3', 3, 4, 'Sa').ok);
  T('3in wall refused on the halves the corner covers', !put(o.state, 'wall3', 3, 4, 'Eb').ok && !put(o.state, 'wall3', 3, 4, 'Sb').ok);
  T('6in wall still refused beside a corner', !put(o.state, 'wall01', 3, 4, 'E').ok);
  let ring = put(E.newState(1), 'riser4', 3, 3).state, all = true; for (const sd of ['NE', 'SE', 'SW', 'NW']) { const r = put(ring, 'cornerOuter', 3, 3, sd); all = all && r.ok; if (r.ok) ring = r.state; }
  T('four outer corners go round one riser, 8 clips', all && E.bom(ring).clip === 8);
  { const base = put(E.newState(1), 'riser4', 3, 3).state, diag = put(base, 'riser4', 2, 4).state, oc = put(diag, 'cornerOuter', 3, 3, 'NE');
    T('outer corner refused beside a diagonal riser', !oc.ok && /diagonally/.test(oc.reason) && !put(put(base, 'riserBoard', 2, 4).state, 'cornerOuter', 3, 3, 'NE').ok);
    T('and fine on the other corners', ['SE', 'SW', 'NW'].every(sd => put(diag, 'cornerOuter', 3, 3, sd).ok));
    T('fits when the diagonal riser curves away', put(put(base, 'riserRound', 2, 4, undefined, 2).state, 'cornerOuter', 3, 3, 'NE').ok && !put(put(base, 'riserRound', 2, 4, undefined, 0).state, 'cornerOuter', 3, 3, 'NE').ok);
    const late = put(put(base, 'cornerOuter', 3, 3, 'NE').state, 'riser4', 2, 4);
    T('a riser placed there later takes the corner off and says so', late.ok && late.removed.length === 1 && !late.state.levels[0].walls['3,3,NE']); }
  // printed and assembled by the project owner (2026-12-24): a two-riser side with an inner corner at each end and stairs across the joint
  for (const stairs of ['wallStair', 'wallStairsCF1']) {
    let u = E.newState(1); for (const [r, c] of [[2, 2], [2, 3], [2, 4], [2, 5], [3, 2], [3, 5]]) u = put(u, 'riser4', r, c).state;
    const before = E.bom(u).clip, l = put(u, 'cornerInner', 3, 3, 'NW'), rt = put(l.state, 'cornerInner', 3, 4, 'NE'), st = put(rt.state, stairs, 2, 3, 'Sba');
    T(stairs + ' across the joint, between two inner corners', l.ok && rt.ok && st.ok && !st.removed.length && E.bom(st.state).clip === before + 6);
    T(stairs + ' on one riser there is refused', !put(rt.state, stairs, 2, 3, 'S').ok);
    T(stairs + ' first, corners after, works too', put(put(put(u, stairs, 2, 3, 'Sba').state, 'cornerInner', 3, 3, 'NW').state, 'cornerInner', 3, 4, 'NE').ok);
  }
  const a = put(two, 'wall01', 2, 3, 'S').state;
  T('one straight wall at an inside corner is fine', !!a);
  T('a second one that would collide is refused, 6in and 3in', !put(a, 'wall01', 3, 2, 'E').ok && !put(a, 'wall3', 3, 2, 'Ea').ok && /collide/.test(put(a, 'wall01', 3, 2, 'E').reason));
  T('a 3in wall on the far half does not collide', put(a, 'wall3', 3, 2, 'Eb').ok);
  T('Board Edging is not affected', put(put(two, 'edgeStraight', 2, 3, 'S').state, 'edgeStraight', 3, 2, 'E').ok);
  T('walls in one straight line are fine', put(put(s, 'wall01', 3, 3, 'S').state, 'wall01', 3, 4, 'S').ok);
}
// --- 6in walls and stairs across the joint between two risers. D4 (3,3) and D5 (3,4) side by side; 'Sba' = S face across the joint
{ const T = (n, c) => t('joint: ' + n, c), put = (s, id, r, c, side, rot) => E.place(s, id, { L: 0, r, c, side, rot }), W = s => Object.keys(s.levels[0].walls);
  const one = put(E.newState(1), 'riser4', 3, 3).state, two = put(one, 'riser4', 3, 4).state, st = put(two, 'wallStairsCF1', 3, 3, 'Sba');
  T('stairs cross the joint', st.ok);
  T('counts 1 part and 2 clips, plus 2 for the riser joint', E.bom(st.state).wallStairsCF1 === 1 && E.bom(st.state).clip === 4);
  T('needs the second riser', !put(one, 'wallCF1', 3, 3, 'Sba').ok);
  T('works on all four faces', put(two, 'wallCF1', 3, 3, 'Nba').ok && ['E', 'W'].every(f => put(put(one, 'riser4', 4, 3).state, 'wallCF1', 3, 3, f + 'ba').ok));
  T('refused at the edge of the board', !put(put(E.newState(1), 'riser4', 3, 7).state, 'wallCF1', 3, 7, 'Sba').ok);
  T('refused if a riser stands against either half', [3, 4].every(c => !put(put(two, 'riser4', 4, c).state, 'wallCF1', 3, 3, 'Sba').ok));
  T('refused onto a Board Level Riser', !put(put(one, 'riserBoard', 3, 4).state, 'wallCF1', 3, 3, 'Sba').ok);
  T('refused onto a curved face, fine on a straight one', !put(put(one, 'riserRound', 3, 4, undefined, 1).state, 'wallCF1', 3, 3, 'Sba').ok && put(put(one, 'riserRound', 3, 4, undefined, 0).state, 'wallCF1', 3, 3, 'Sba').ok);
  T('3in walls, corners and Board Edging do not cross a joint', ['wall3', 'cornerOuter', 'edgeStraight'].every(id => !put(two, id, 3, 3, 'Sba').ok));
  T('blocks both full faces and the two halves it covers', !put(st.state, 'wall01', 3, 3, 'S').ok && !put(st.state, 'wall01', 3, 4, 'S').ok && !put(st.state, 'wall3', 3, 3, 'Sb').ok && !put(st.state, 'wall3', 3, 4, 'Sa').ok);
  T('refused over a wall on either riser', [['wall01', 3, 'S'], ['wall01', 4, 'S'], ['wall3', 3, 'Sb'], ['wall3', 4, 'Sa']].every(([id, c, sd]) => !put(put(two, id, 3, c, sd).state, 'wall01', 3, 3, 'Sba').ok));
  T('swaps with another 6in wall', W(put(st.state, 'wall01', 3, 3, 'Sba').state).join() === '3,3,Sba');
  T('removing either riser removes it', [3, 4].every(c => !W(E.remove(st.state, { t: 'riser', L: 0, r: 3, c }).state).length));
  T('a riser placed against it removes it, and the notice names both tiles', [3, 4].every(c => /across D4-D5/.test(put(st.state, 'riser4', 4, c).removed.join())));
  T('listed with the second riser too', E.wallsNextDoor(st.state.levels[0], 3, 4).join() === '3,3,Sba' && !E.wallsNextDoor(st.state.levels[0], 3, 3).length);
  // the whole layout on page 9 of the CF1 manual: 3in wall, stairs across the joint, outer corner, 3in wall. 6 half-faces, 8 clips
  let s = two, ok = true; for (const [id, c, sd] of [['wall3', 3, 'Sa'], ['wallStairsCF1', 3, 'Sba'], ['cornerOuter', 4, 'SE'], ['wall3', 4, 'Ea']]) { const r = put(s, id, 3, c, sd); ok = ok && r.ok; if (r.ok) s = r.state; }
  T('CF1 manual page 9 builds, with 8 clips', ok && E.bom(s).clip === 8 && !E.prune(JSON.parse(JSON.stringify(s))).length);
  // three risers in a row: two walls across the two joints, 3in walls at the ends
  let row = put(two, 'riser4', 3, 5).state; row = put(put(row, 'wall01', 3, 3, 'Sba').state, 'wall02', 3, 4, 'Sba');
  T('walls across neighbouring joints sit side by side', row.ok && put(put(row.state, 'wall3', 3, 3, 'Sa').state, 'wall3', 3, 5, 'Sb').ok);
  // an inside corner: a wall across a joint whose end reaches it collides like any other
  let ell = put(put(put(E.newState(1), 'riser4', 2, 3).state, 'riser4', 2, 4).state, 'riser4', 3, 2).state; ell = put(ell, 'riser4', 2, 2).state;
  T('kept clear of an inside corner, it does not collide', put(put(ell, 'wall01', 2, 3, 'Sba').state, 'wall01', 3, 2, 'E').ok); }
// ---- round corner parts ----
(function(){
  const E=require('../src/engine.js');let s=E.newState(1),r;
  const P=(id,t)=>{r=E.place(s,id,Object.assign({L:0},t));if(r.ok)s=r.state;return r.ok?null:r.reason;};
  const T=(n,c)=>t('round: '+n,c);
  T('round riser stores rotation',P('riserRound',{r:2,c:2,rot:2})===null&&s.levels[0].cells[2][2].rr===2);
  T('normal topper rejected on round riser',!!P('cobble01',{r:2,c:2}));
  T('round topper takes riser rotation',P('cobbleRound',{r:2,c:2,rot:0})===null&&s.levels[0].cells[2][2].cap.rot===2);
  T('Round Corner Wall only at the round corner',!!P('wallRound',{r:2,c:2,side:'NE'})&&P('wallRound',{r:2,c:2,side:'SW'})===null);
  T('straight wall on the curved face rejected',!!P('wall01',{r:2,c:2,side:'S'})&&P('wall01',{r:2,c:2,side:'N'})===null);
  T('square corner on the round corner rejected',!!P('cornerOuter',{r:2,c:2,side:'SW'}));
  const q=E.rotate(s,0,2,2);
  T('rotating riser turns cap and drops walls that no longer fit',q.ok&&q.state.levels[0].cells[2][2].rr===3&&q.state.levels[0].cells[2][2].cap.rot===3&&Object.keys(q.state.levels[0].walls).length===0&&q.removed.length===2);
  T('round cap needs a round riser',(P('riser4',{r:4,c:4}),!!P('boosterRound',{r:4,c:4})));
  T('corner fill booster goes on a square riser, keeps rot',P('boosterCornerCobble',{r:4,c:4,rot:1})===null&&s.levels[0].cells[4][4].cap.rot===1);
  T('round riser refuses normal booster',(P('riserRound',{r:6,c:6,rot:0}),!!P('booster',{r:6,c:6})));
  T('removing the round riser removes its round cap',(()=>{const x=E.remove(s,{t:'riser',L:0,r:2,c:2});return !x.state.levels[0].cells[2][2].cap;})());
  T('round risers clip to neighbours: 1 on a curved face',(()=>{let t=E.newState(1),a=E.place(t,'riserRound',{L:0,r:0,c:0,rot:0}).state;a=E.place(a,'riser4',{L:0,r:0,c:1}).state;return E.bom(a).clip===1;})());
  { const joint=(ra,rb,down)=>{let a=E.place(E.newState(1),'riserRound',{L:0,r:2,c:2,rot:ra}).state;a=E.place(a,'riserRound',{L:0,r:down?3:2,c:down?2:3,rot:rb}).state;return E.bom(a).clip||0;};
    T('2 clips on a straight face, 1 where one curves',joint(3,1)===2&&joint(0,1)===1&&joint(1,1,true)===1);
    T('two curved faces: 1 clip if their flat halves meet, none if they miss',joint(0,3)===1&&joint(0,2)===0); }
  T('Round Corner Wall takes 2 clips',(()=>{let a=E.place(E.newState(1),'riserRound',{L:0,r:2,c:2,rot:0}).state;a=E.place(a,'wallRound',{L:0,r:2,c:2,side:'NE'}).state;return E.bom(a).clip===2;})());
})();
// ---- board edging, 2 peg booster, blank topper corner ----
(function(){
  const E=require('../src/engine.js');let s=E.newState(1),r;
  const P=(id,t)=>{r=E.place(s,id,Object.assign({L:0},t));if(r.ok)s=r.state;return r.ok?null:r.reason;};
  const T=(n,c)=>t('new: '+n,c);
  T('edging needs a riser',!!P('edgeStraight',{r:2,c:2,side:'N'}));
  T('edging fits a Board Level Riser',(P('riserBoard',{r:2,c:2}),P('edgeStraight',{r:2,c:2,side:'N'})===null));
  T('retaining wall still refused on Board Level Riser',!!P('wall01',{r:2,c:2,side:'S'}));
  T('edging corner on a 4 Way Riser',(P('riser4',{r:4,c:4}),P('edgeCorner',{r:4,c:4,side:'NE'})===null));
  T('edging shares faces with walls (face taken)',!!P('wall01',{r:4,c:4,side:'N'}));
  T('edging blocked by a neighbouring riser',(P('riser4',{r:4,c:5}),!P('edgeStraight',{r:4,c:4,side:'E'})===false));
  T('neighbour riser removed the edging corner? (E face of NE corner)',!Object.keys(s.levels[0].walls).some(k=>k.startsWith('4,4,NE')));
  { const row=(...ids)=>{let a=E.newState(1);ids.forEach((id,c)=>{a=E.place(a,id,{L:0,r:0,c}).state;});return a;};
    T('two Board Level Risers side by side: 2 clips',E.bom(row('riserBoard','riserBoard')).clip===2);
    T('three in a row: 4 clips',E.bom(row('riserBoard','riserBoard','riserBoard')).clip===4);
    T('a Board Level Riser next to a 4 Way Riser: none counted',!E.bom(row('riserBoard','riser4')).clip);
    let f=E.newState(1);for(let r=0;r<8;r++)for(let c=0;c<8;c++)f=E.place(f,'riserBoard',{L:0,r,c}).state;T('a full base board: 224 clips',E.bom(f).clip===224); }
  T('edging uses no clips',(()=>{let a=E.newState(1);a=E.place(a,'riserBoard',{L:0,r:0,c:0}).state;a=E.place(a,'edgeStraight',{L:0,r:0,c:0,side:'W'}).state;const b=E.bom(a);return b.edgeStraight===1&&!b.clip;})());
  T('edging refused on a Corner Riser Round',(P('riserRound',{r:6,c:6,rot:0}),!!P('edgeStraight',{r:6,c:6,side:'N'})));
  T('2 peg booster goes on a square riser',(P('riser4',{r:0,c:0}),P('booster2',{r:0,c:0})===null));
  T('2 peg booster refused on a round riser',!!P('booster2',{r:6,c:6}));
  T('2 peg booster allows a floor-2 riser',(()=>{let a=E.newState(2);a=E.place(a,'riser4',{L:0,r:0,c:0}).state;a=E.place(a,'booster2',{L:0,r:0,c:0}).state;return E.place(a,'riser4',{L:1,r:0,c:0}).ok;})());
  T('blank corner topper needs a round riser',(P('riser4',{r:7,c:0}),!!P('blankCorner',{r:7,c:0})));
  T('blank corner topper takes riser rotation',P('blankCorner',{r:6,c:6,rot:0})===null&&s.levels[0].cells[6][6].cap.rot===0);
  T('blank corner topper refused on a plain topper slot of round riser? normal blank refused',(()=>{let a=E.newState(1);a=E.place(a,'riserRound',{L:0,r:1,c:1,rot:1}).state;return !E.place(a,'blank',{L:0,r:1,c:1}).ok&&E.place(a,'blankCorner',{L:0,r:1,c:1}).ok;})());
})();
// 6in Stair Walls facing each other: their stairs stick out .63 of a tile each, so one tile between them is not enough
(()=>{ const T=(n,c)=>t('stairs: '+n,c), SW='wallStair';
  const risers=l=>l.reduce((a,[r,c])=>E.place(a,'riser4',{L:0,r,c}).state,E.newState(1)), put=(s,id,r,c,side)=>E.place(s,id,{L:0,r,c,side});
  const ns=risers([[1,3],[3,3]]), ew=risers([[3,1],[3,3]]);
  const A=put(ns,SW,1,3,'S').state, B=put(ns,SW,3,3,'N').state, C=put(ew,SW,3,1,'E').state, D=put(ew,SW,3,3,'W').state, x=put(A,SW,3,3,'N');
  T('refused across one tile, whichever side comes first', !x.ok&&!put(B,SW,1,3,'S').ok&&!put(C,SW,3,3,'W').ok&&!put(D,SW,3,1,'E').ok);
  T('the reason names the other wall', /B4/.test(x.reason)&&/stairs/.test(x.reason));
  T('any other wall may face it, also the 6in Stairs', put(A,'wall01',3,3,'N').ok&&put(A,'wallCF1',3,3,'N').ok&&put(A,'wallStairsCF1',3,3,'N').ok);
  T('allowed across two tiles', put(put(risers([[1,3],[4,3]]),SW,1,3,'S').state,SW,4,3,'N').ok);
  T('allowed back to back and on neighbouring columns', put(A,SW,1,3,'N').ok&&put(put(risers([[1,3],[3,4]]),SW,1,3,'S').state,SW,3,4,'N').ok);
  const wide=risers([[1,3],[1,4],[3,3],[3,4]]);
  T('across joints: refused when straight opposite', !put(put(wide,SW,1,3,'Sba').state,SW,3,3,'Nba').ok);
  T('across joints: allowed half a tile apart', put(put(wide,SW,1,3,'Sba').state,SW,3,3,'N').ok&&put(put(wide,SW,1,3,'Sba').state,SW,3,4,'N').ok);
  const bad=JSON.parse(JSON.stringify(A)); { const k=Object.keys(B.levels[0].walls)[0]; bad.levels[0].walls[k]=SW; const gone=E.prune(bad); T('a saved layout with such a pair loses one of them, with a notice', Object.keys(bad.levels[0].walls).length===1&&gone.length===1); }
})();
console.log(fails ? fails + ' FAILED (incl. round)' : 'ALL PASSED (incl. round)');
process.exit(fails ? 1 : 0);
