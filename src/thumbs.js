// ---- Part art: the single source for every code-generated picture of a part. ----
// Pure functions (no DOM, no CSS variables), so the same code runs in the page and in Node (tools/build_assets.js).
//   glyph(part,x,y,s,rot)   flat top-down tile art, used by the board renderers
//   partThumb(part,{view,size})  standalone <svg> string, view = 'iso' (3/4 view) or 'top' (plan view)
// Tile colours (flat top-down art) and part colours (risers, walls, clips...). Hex values so exported SVGs look the same everywhere.
const COLORS = { cobble: '#8f887a', planks: '#94704a', street: '#6a6e75', blank: '#a49f94', wall: '#85806f' };
const PART_COL = { riser: '#5a606a', board: '#8a909a', booster: '#a3a8b0', wall: '#8d8672', clip: '#c0612a', pipe: '#9aa0a8', road: '#c9c2ac', ink: '#2d2b27', edge: '#7d7566' };

// Small seeded random generator, so a topper's stones look the same every time it is drawn.
function rnd(seed) { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); }
// ---------- shared geometry for the round-corner parts ----------
// Everything here works in plain (x, y) plan coordinates (y points down the page), so the same code serves the thumbnails,
// the 2D board (pixels) and the isometric board (riser units). A "corner index" k means which corner is rounded:
// 0 = NE, 1 = SE, 2 = SW, 3 = NW (clockwise), the same order as a Corner Riser Round's rotation.
const ROUND_R = 0.6;                                   // radius of the rounded corner, as a fraction of one riser
const SXY = [[-1, -1], [1, -1], [1, 1], [-1, 1]];       // direction each box corner points: NW, NE, SE, SW
// Points on an arc about the rounded corner's centre, running from one straight edge to the other.
function cornerArc(x0, y0, x1, y1, k, R, rad, n) {
  const C = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], ci = (k + 1) % 4, a = SXY[ci];
  const ctr = [C[ci][0] - a[0] * R, C[ci][1] - a[1] * R], asc = (ci === 1 || ci === 3), out = [];
  for (let j = 0; j <= n; j++) { const t = (asc ? j / n : 1 - j / n) * Math.PI / 2; out.push([ctr[0] + rad * a[0] * Math.sin(t), ctr[1] + rad * a[1] * Math.cos(t)]); }
  return out;
}
// A rectangle with corner k rounded, as a clockwise polygon.
function roundOutline(x0, y0, x1, y1, k, R, n) {
  n = n || 8; const C = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], ci = (k + 1) % 4, out = [];
  C.forEach((c, i) => { if (i !== ci) out.push(c); else cornerArc(x0, y0, x1, y1, k, R, R, n).forEach(q => out.push(q)); });
  return out;
}
// The sliver between the rounded corner and the square corner it replaces (the stone-filled part of a Corner Booster Ring).
function spandrel(x0, y0, x1, y1, k, R, n) {
  const C = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  return [C[(k + 1) % 4]].concat(cornerArc(x0, y0, x1, y1, k, R, R, n || 8));
}
// The Round Corner Wall: a band of thickness T just outside the curve.
// `tail` adds a straight leg at each end of the curve, running along the riser's two straight faces (away from the rounded corner),
// like the real Round Corner Wall which has short straight ends on either side of the curve.
function bandPoly(x0, y0, x1, y1, k, R, T, n, tail) {
  n = n || 8; tail = tail || 0;
  const O = cornerArc(x0, y0, x1, y1, k, R, R + T, n), I = cornerArc(x0, y0, x1, y1, k, R, R, n);
  if (tail <= 0) return O.concat(I.slice().reverse());
  const C = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]][(k + 1) % 4];   // the square corner the curve replaces
  const dir = a => { const dx = a[0] - C[0], dy = a[1] - C[1], d = Math.hypot(dx, dy) || 1; return [dx / d * tail, dy / d * tail]; };
  const d0 = dir(I[0]), d1 = dir(I[n]), mv = (q, d) => [q[0] + d[0], q[1] + d[1]];
  return [mv(O[0], d0)].concat(O, [mv(O[n], d1), mv(I[n], d1)], I.slice().reverse(), [mv(I[0], d0)]);
}
const _pl = a => a.map(q => q[0].toFixed(2) + ',' + q[1].toFixed(2)).join(' ');
// Draws a straight-sided solid made from a plan polygon (so it can have a curved side) between heights z0 and z1.
//   poly      clockwise or anticlockwise plan polygon;  P(x, y, z) projects to the picture;  dw = [dx, dy] = direction towards the viewer
//   sideFill  function(normal) -> colour of a side face;  topFill  colour of the lid
//   o.hole    {poly, zb, wallFill(normal), floor}: a pocket cut into the lid (a riser's hollow);  o.ring: cut through, no pocket
// Only the sides turned towards the viewer are drawn, far ones first. Use for single convex-ish shapes (it does no depth sorting between solids).
function prismSvg(poly, z0, z1, P, dw, sideFill, topFill, o) {
  o = o || {};
  const edges = pg => {
    const area = pg.reduce((a, p, i) => { const q = pg[(i + 1) % pg.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0), sg = area > 0 ? 1 : -1, e = [];
    pg.forEach((p, i) => { const q = pg[(i + 1) % pg.length], dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy); if (len < 1e-9) return;
      e.push({ p, q, n: [sg * dy / len, -sg * dx / len] }); });
    return e;
  };
  const stroke = ' stroke="rgba(0,0,0,.38)" stroke-width=".9" stroke-linejoin="round"';
  const sides = edges(poly).filter(e => e.n[0] * dw[0] + e.n[1] * dw[1] > 1e-6)
    .map(e => ({ d: (e.p[0] + e.q[0]) / 2 * dw[0] + (e.p[1] + e.q[1]) / 2 * dw[1], e })).sort((a, b) => a.d - b.d);
  let out = sides.map(({ e }) => `<polygon points="${_pl([P(e.p[0], e.p[1], z0), P(e.q[0], e.q[1], z0), P(e.q[0], e.q[1], z1), P(e.p[0], e.p[1], z1)])}" fill="${sideFill(e.n)}"${stroke}/>`).join('');
  const top = poly.map(q => P(q[0], q[1], z1));
  if (o.hole) {
    const inn = o.hole.poly.map(q => P(q[0], q[1], z1));
    out += `<path d="M${_pl(top).replace(/ /g, 'L')}ZM${_pl(inn).replace(/ /g, 'L')}Z" fill="${topFill}" fill-rule="evenodd"${stroke}/>`;
    if (!o.ring) {
      out += `<polygon points="${_pl(o.hole.poly.map(q => P(q[0], q[1], o.hole.zb)))}" fill="${o.hole.floor}"/>`;
      edges(o.hole.poly).filter(e => e.n[0] * dw[0] + e.n[1] * dw[1] < -1e-6).forEach(e => {   // pocket walls facing the viewer
        out += `<polygon points="${_pl([P(e.p[0], e.p[1], z1), P(e.q[0], e.q[1], z1), P(e.q[0], e.q[1], o.hole.zb), P(e.p[0], e.p[1], o.hole.zb)])}" fill="${o.hole.wallFill(e.n)}"/>`;
      });
    }
  } else out += `<polygon points="${_pl(top)}" fill="${topFill}"${stroke}/>`;
  return out + (o.art || '');
}
// ---------- small drawing toolkit shared by the topper art and the thumbnails ----------
function shade(hex, f) { const n = parseInt(hex.slice(1), 16); const c = v => Math.max(0, Math.min(255, Math.round(v * f))); return '#' + [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => c(v).toString(16).padStart(2, '0')).join(''); }
const _num = v => '' + Math.round(v * 10) / 10;   // one decimal; toFixed() is many times slower, and this runs for every corner of every stone
const _d = a => { let s = 'M'; for (let i = 0; i < a.length; i++) s += (i ? 'L' : '') + Math.round(a[i][0] * 10) / 10 + ' ' + Math.round(a[i][1] * 10) / 10; return s + 'Z'; };
// Cuts a polygon down to the part inside a convex polygon (Sutherland-Hodgman). Stones are trimmed with this, so no clipPath ids are needed.
function clipConvex(poly, clip) {
  const area = clip.reduce((a, p, i) => { const q = clip[(i + 1) % clip.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0), sg = area > 0 ? 1 : -1;
  let out = poly;
  for (let i = 0; i < clip.length && out.length; i++) {
    const a = clip[i], b = clip[(i + 1) % clip.length], side = p => sg * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])), inp = out;
    out = [];
    inp.forEach((p, k) => { const q = inp[(k + 1) % inp.length], sp = side(p), sq = side(q);
      if (sp >= 0) out.push(p);
      if ((sp >= 0) !== (sq >= 0)) { const t = sp / (sp - sq); out.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]); } });
  }
  return out.length > 2 ? out : null;
}
// Collects many small shapes into one <path> per colour, which keeps the number of SVG elements low.
function inkwell() {
  const m = new Map();
  return { add(fill, pts) { if (pts) m.set(fill, (m.get(fill) || '') + _d(pts)); }, svg: () => [...m].map(([f, d]) => `<path fill="${f}" d="${d}"/>`).join('') };
}
const TONES = [.9, 1, 1, 1.1];   // stones vary a little around their base colour
// A running-bond course of bricks over a rectangle (u0..u1, v0..v1). cb(polygon, toneIndex) receives each brick.
// Courses are fixed to v = 0 and depend only on the seed, so neighbouring pieces of one wall line up.
function bricks(u0, u1, v0, v1, seed, rowH, brickW, gap, cb) {
  for (let j = Math.floor(v0 / rowH + 1e-6); j * rowH < v1 - 1e-6; j++) {
    const r = rnd((seed * 17 + (j + 40) * 29) % 997); r();
    let u = Math.floor(u0 / brickW) * brickW - brickW * (1 + r() * .3 + (j & 1 ? .5 : 0));
    for (let n = 0; u < u1 && n < 200; n++) {
      const w = brickW * (.72 + r() * .56), t = Math.floor(r() * 4), g = gap / 2;
      if (u + w > u0) cb([[u + g, j * rowH + g], [u + w - g, j * rowH + g], [u + w - g, (j + 1) * rowH - g], [u + g, (j + 1) * rowH - g]], t);
      u += w;
    }
  }
}

// ---------- topper art, drawn in a 100 x 100 square ----------
const _sq = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
const _circ = (cx, cy, r, n) => Array.from({ length: n || 20 }, (_, i) => [cx + r * Math.cos(i / (n || 20) * 2 * Math.PI), cy + r * Math.sin(i / (n || 20) * 2 * Math.PI)]);
// Rounded cobbles filling a convex region, on a darker mortar bed.
function cobbles(region, col, seed, cell) {
  const c = cell || 12.5, w = inkwell(), r = rnd(seed * 3 + 11), xs = region.map(q => q[0]), ys = region.map(q => q[1]), y1 = Math.max(...ys), x1 = Math.max(...xs);
  for (let y = 0, j = 0; y < 100; y += c * .84, j++) for (let x = -(j & 1 ? c * .55 : 0) - r() * 3; x < 100;) {
    const ww = c * (.75 + r() * .55), hh = c * .84, g = .9, k = 2.2 + r() * 1.6, jx = () => (r() - .5) * 1.3, a = x + g, b = x + ww - g, t = y + g, e = y + hh - g, tone = TONES[Math.floor(r() * 4)];
    const st = [[a + k, t + jx()], [b - k, t + jx()], [b + jx(), t + k], [b, e - k], [b - k, e + jx()], [a + k, e], [a + jx(), e - k], [a, t + k]];
    if (x < x1 && y < y1) w.add(shade(col, tone), clipConvex(st, region));
    x += ww;
  }
  return `<path fill="${shade(col, .66)}" d="${_d(region)}"/>` + w.svg();
}
// Squared paving slabs in a running bond.
function flags(region, col, seed, rowH, slabW) {
  const w = inkwell();
  bricks(0, 100, 0, 100, seed, rowH || 12.5, slabW || 21, 1.5, (b, t) => w.add(shade(col, TONES[t]), clipConvex(b, region)));
  return `<path fill="${shade(col, .66)}" d="${_d(region)}"/>` + w.svg();
}
// A loose plank: centre, length, angle in degrees, width.
function plank(cx, cy, len, deg, wd) {
  const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), h = (wd || 6) / 2, l = len / 2, at = (u, v) => [cx + u * c - v * s, cy + u * s + v * c];
  return `<path fill="${shade(COLORS.planks, .5)}" d="${_d([at(-l + 1, -h + 1.6), at(l + 1, -h + 1.6), at(l + 1, h + 1.8), at(-l + 1, h + 1.8)])}"/><path fill="${shade(COLORS.planks, 1.12)}" d="${_d([at(-l, -h), at(l - 1.5, -h), at(l, h), at(-l + 1, h)])}"/><path stroke="rgba(0,0,0,.35)" stroke-width=".9" fill="none" d="M${at(-l + 2, 0).map(_num).join(' ')}L${at(l - 2, .4).map(_num).join(' ')}"/>`;
}
// Fixed planking, boards running down the page, over a rectangle.
function deck(x0, y0, x1, y1, n, seed) {
  const w = inkwell(), r = rnd(seed + 5), bw = (x1 - x0) / n;
  let nails = '';
  for (let i = 0; i < n; i++) { const a = x0 + i * bw, e = y1 - r() * 2.5; w.add(shade(COLORS.planks, [.88, 1, 1.1, 1.18][Math.floor(r() * 4)]), _sq(a + .6, y0 + 1 + r() * 2, a + bw - .6, e)); nails += `M${_num(a + bw / 2)} ${_num(y0 + 5)}v1.4M${_num(a + bw / 2)} ${_num(y1 - 6)}v1.4`; }
  return `<path fill="${shade(COLORS.planks, .5)}" d="${_d(_sq(x0, y0, x1, y1))}"/>${w.svg()}<path d="${nails}" stroke="${PART_COL.ink}" stroke-width="1.6" fill="none"/>`;
}
// A square grid of holes in a stone frame.
function gridGrate(x0, y0, x1, y1, nx, ny, frame) {
  let o = `<path fill="${shade(COLORS.cobble, 1.14)}" stroke="rgba(0,0,0,.45)" stroke-width="1" d="${_d(_sq(x0 - frame, y0 - frame, x1 + frame, y1 + frame))}"/>`, d = '';
  const w = (x1 - x0) / nx, h = (y1 - y0) / ny;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) d += _d(_sq(x0 + i * w + w * .14, y0 + j * h + h * .14, x0 + (i + 1) * w - w * .14, y0 + (j + 1) * h - h * .14));
  return o + `<path fill="${shade(COLORS.cobble, .72)}" d="${_d(_sq(x0, y0, x1, y1))}"/><path fill="${PART_COL.ink}" d="${d}"/>`;
}
// Stones set in rings round (cx, cy) between radii r0 and r1.
function ringStones(cx, cy, r0, r1, n, col, seed) {
  const w = inkwell(), r = rnd(seed + 3), g = .8;
  for (let i = 0; i < n; i++) {
    const a0 = i / n * 2 * Math.PI + g / r1, a1 = (i + 1) / n * 2 * Math.PI - g / r1, am = (a0 + a1) / 2, at = (a, q) => [cx + q * Math.cos(a), cy + q * Math.sin(a)];
    w.add(shade(col, TONES[Math.floor(r() * 4)]), [at(a0, r0 + g / 2), at(am, r0 + g / 2), at(a1, r0 + g / 2), at(a1, r1 - g / 2), at(am, r1 - g / 2), at(a0, r1 - g / 2)]);
  }
  return `<circle cx="${cx}" cy="${cy}" r="${r1}" fill="${shade(col, .6)}"/>` + w.svg();
}
// A round iron grate with a stone ring.
function roundGrate(cx, cy, r) {
  let d = '';
  for (let i = -2; i <= 2; i++) { const q = i * r * .3, h = Math.sqrt(Math.max(0, r * r * .8 - q * q)); d += `M${_num(cx + q)} ${_num(cy - h)}V${_num(cy + h)}M${_num(cx - h)} ${_num(cy + q)}H${_num(cx + h)}`; }
  return ringStones(cx, cy, r, r * 1.38, 14, shade(COLORS.cobble, 1.1), 2) + `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${PART_COL.ink}"/><path d="${d}" stroke="${shade(PART_COL.pipe, .85)}" stroke-width="${_num(r * .11)}" fill="none"/>`;
}
// The carved roundel under the anchor, skull and star.
function roundel() {
  const c = shade(COLORS.cobble, 1.1);
  return ringStones(50, 50, 28, 38, 18, c, 1) + `<circle cx="50" cy="50" r="28" fill="${shade(COLORS.cobble, .62)}"/><circle cx="50" cy="50" r="26.6" fill="${shade(COLORS.cobble, 1.24)}"/>`;
}
function topperBase(g) {
  if (g === 'blank' || g === 'blankRound') return 'blank';
  if (/^street|^path/.test(g)) return 'street';
  return 'cobble';
}
// Quarter disc in the bottom-right (SE) corner of the square, used for bends.
const _qSE = r => [[100, 100]].concat(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * Math.PI / 2; return [100 - r * Math.cos(a), 100 - r * Math.sin(a)]; }));
// Pavement square with its inner corner rounded; cx, cy = which corner of the tile (0 or 100).
const _kerbCorner = (cx, cy, s) => { const sx = cx ? -1 : 1, sy = cy ? -1 : 1, r = s * .45, pts = [[cx, cy], [cx + sx * s, cy]]; for (let i = 0; i <= 5; i++) { const a = i / 5 * Math.PI / 2; pts.push([cx + sx * (s - r + r * Math.cos(a)), cy + sy * (s - r + r * Math.sin(a))]); } pts.push([cx, cy + sy * s]); return pts; };
// Streets and footpaths: light cobbled road, grey slab pavement, a kerb where they meet. At rotation 0 a straight runs
// up and down the page, a corner joins the bottom and right edges, a T joins left, right and bottom, an end opens at the bottom.
function streetArt(p, seed) {
  const g = p.glyph, all = _sq(0, 0, 100, 100), road = reg => cobbles(reg, PART_COL.road, seed), pave = reg => flags(reg, COLORS.street, seed + 2);
  const kerbCol = shade(COLORS.street, 1.28), kerb = d => `<path d="${d}" fill="none" stroke="rgba(0,0,0,.45)" stroke-width="5"/><path d="${d}" fill="none" stroke="${kerbCol}" stroke-width="3.2"/>`;
  const gutter = d => `<path d="${d}" fill="none" stroke="${shade(PART_COL.road, .6)}" stroke-width="5"/><path d="${d}" fill="none" stroke="${shade(PART_COL.road, 1.1)}" stroke-width="3" stroke-dasharray="9 1.4"/>`;
  const kerbOf = reg => kerb('M' + reg.slice(1).map(q => q.map(_num).join(' ')).join('L'));
  const K = 26, drain = gridGrate(45, 45, 55, 55, 3, 3, 2);
  const corner = (x, y) => { const reg = _kerbCorner(x, y, K); return pave(reg) + kerbOf(reg); };
  switch (g) {
    case 'streetS': return road(all) + pave(_sq(0, 0, K, 100)) + pave(_sq(100 - K, 0, 100, 100)) + kerb(`M${K} 0V100M${100 - K} 0V100`) + gutter('M50 0V100')
      + (p.id === 'streetS01' ? plank(13, 26, 34, 74, 6) + plank(20, 66, 26, 120, 5) + plank(86, 60, 30, 82, 6) : p.id === 'streetS02' ? drain : p.id === 'streetS03' ? roundGrate(50, 50, 10) + plank(86, 24, 26, 70, 5) : '');
    case 'streetC': { const o = _qSE(100 - K), m = _qSE(K); return pave(all) + road(o) + kerbOf(o) + pave(m) + kerbOf(m) + gutter('M' + _qSE(50).slice(1).map(q => q.map(_num).join(' ')).join('L')); }
    case 'streetT': return road(all) + gutter('M0 50H100M50 50V100') + pave(_sq(0, 0, 100, K)) + kerb(`M0 ${K}H100`) + corner(0, 100) + corner(100, 100) + drain;
    case 'streetX': return road(all) + gutter('M0 50H100M50 0V100') + corner(0, 0) + corner(100, 0) + corner(0, 100) + corner(100, 100) + drain;
    case 'streetEnd': return pave(all) + road(_sq(K, 40, 100 - K, 100)) + gutter('M50 56V100') + kerb(`M${K} 100V40H${100 - K}V100`) + gridGrate(43, 50, 57, 62, 4, 3, 2);
    case 'pathS': return road(all) + pave(_sq(0, 0, K, 100)) + kerb(`M${K} 0V100`);
    case 'pathT': return road(all) + corner(0, 100) + corner(100, 100);
  }
  if (p.id === 'pathOuter') { const o = _qSE(100 - K); return pave(all) + road(o) + kerbOf(o); }   // pavement on the outside of the bend
  return road(all) + corner(100, 100);                                                             // pathInner: only the inside corner is paved
}
// Loose planks and grates that tell the plain toppers apart, following the kit's parts list.
const TOPPER_EXTRAS = {
  cf1Top02: () => roundGrate(34, 30, 14) + plank(40, 74, 26, 20, 5) + plank(72, 60, 34, 48, 5),
  cf1Top03: () => [18, 26, 34, 42].map((y, i) => plank(48 + i * 2, y, 44, 2 + i, 7)).join('') + [64, 72, 80, 88].map((y, i) => plank(28 - i, y, 42, 4 - i * 2, 7)).join('') + plank(80, 62, 34, 70, 5) + plank(86, 60, 30, 112, 5),
  cf1Top04: () => [[24, 34, 17], [66, 22, 13], [74, 68, 19], [32, 78, 12]].map(([x, y, q], i) => `<path fill="${shade(COLORS.cobble, 1.06)}" stroke="${shade(COLORS.cobble, .86)}" stroke-width="1.2" stroke-linejoin="round" d="${_d(_circ(x, y, q, 9).map(([a, b], k) => [x + (a - x) * (1 + (k * 5 + i) % 4 * .12), y + (b - y) * (.7 + (k * 3 + i) % 4 * .08)]))}"/>`).join(''),   // worn smooth in patches
  cf1Top05: () => roundGrate(50, 52, 8) + plank(30, 14, 40, -4, 6) + plank(32, 22, 38, 6, 6) + plank(16, 58, 36, 75, 6) + plank(66, 80, 44, -14, 6) + plank(82, 74, 30, 40, 5) + plank(76, 28, 24, 30, 5),
  cobble02: () => ringStones(50, 50, 24, 34, 16, shade(COLORS.cobble, 1.1), 1) + cobbles(_circ(50, 50, 24, 24), COLORS.cobble, 4) + ringStones(50, 50, 6, 12, 8, shade(COLORS.cobble, 1.1), 3) + `<circle cx="50" cy="50" r="6" fill="${shade(COLORS.cobble, 1.2)}"/>`,
  cobble03: () => plank(26, 30, 40, 70, 7) + plank(38, 40, 36, 118, 6) + plank(66, 24, 34, 140, 6),
  cobble04: () => plank(22, 30, 40, 100, 6) + plank(30, 32, 34, 82, 6) + plank(80, 30, 38, 62, 6) + plank(72, 36, 30, 80, 5) + plank(54, 84, 40, -8, 6) + plank(52, 76, 30, 10, 5),
  planks01: () => plank(20, 14, 26, 10, 5),
  planks02: () => plank(86, 40, 30, 80, 5),
  planks03: () => plank(34, 34, 34, 66, 6) + plank(46, 36, 28, 108, 5)
};
function topperArt(p) {
  const g = p.glyph, seed = (p.seed || 1) + 7, all = _sq(0, 0, 100, 100), ink = PART_COL.ink;
  if (p.round) {   // rounded corner at the top right (NE)
    const R = ROUND_R * 100, reg = roundOutline(0, 0, 100, 100, 0, R, 10);
    if (g === 'blankRound') return `<path fill="${COLORS.blank}" d="${_d(reg)}"/><path fill="none" stroke="${shade(COLORS.blank, 1.14)}" stroke-width="1.6" d="${_d(roundOutline(4, 4, 96, 96, 0, R - 4, 10))}"/>`;
    let o = cobbles(reg, COLORS.cobble, seed);
    // Boardwalk: planks along the two straight edges, meeting at a mitred corner
    if (g === 'boardRound') { const w = inkwell(), r = rnd(5), bw = 30;
      for (let i = 0; i < 12; i++) { const a = i * 100 / 12, b = a + 100 / 12, t = () => shade(COLORS.planks, [.88, 1, 1.1, 1.18][Math.floor(r() * 4)]);
        w.add(t(), clipConvex(_sq(a + .6, 100 - bw, b - .6, 100), [[0, 100], [100, 100], [100, 100 - bw], [bw, 100 - bw]]));
        w.add(t(), clipConvex(_sq(0, a + .6, bw, b - .6), [[0, 0], [bw, 0], [bw, 100 - bw], [0, 100]])); }
      o += `<path fill="${shade(COLORS.planks, .5)}" d="M0 0H${bw}V${100 - bw}H100V100H0Z"/>` + w.svg() + `<path d="M${bw} 0V${100 - bw}H100" fill="none" stroke="${shade(COLORS.planks, .62)}" stroke-width="2.6"/>`; }
    return o;
  }
  if (g === 'blank') return `<path fill="${COLORS.blank}" d="${_d(all)}"/><path fill="none" stroke="${shade(COLORS.blank, 1.14)}" stroke-width="1.6" d="M4 4H96V96H4Z"/>`;
  if (/^street|^path/.test(g)) return streetArt(p, seed);
  const cf1 = /^cf1Top/.test(p.id);
  let o = cf1 ? flags(all, COLORS.cobble, seed, 10, 15) : cobbles(all, COLORS.cobble, seed);
  if (g === 'planks') o += deck(0, 66, 100, 100, p.seed === 2 ? 13 : 11, p.seed) + `<path d="M0 65H100" stroke="${shade(COLORS.planks, .62)}" stroke-width="3.4"/><path d="M0 64.4H100" stroke="${shade(COLORS.planks, 1.2)}" stroke-width="1.4"/>` + (p.seed === 3 ? plank(80, 84, 36, -8, 6) + plank(78, 92, 30, 4, 5) : '');
  if (g === 'drain') o += gridGrate(42, 36, 58, 64, 4, 7, 2.5);
  if (g === 'grate') o += gridGrate(29, 29, 71, 71, 8, 8, 6);
  if (g === 'star') { const pt = []; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? 9.5 : 24; pt.push([50 + Math.cos(a) * rr, 50 + Math.sin(a) * rr]); }
    o += roundel() + `<path fill="${ink}" d="${_d(pt)}"/><path stroke="${shade(COLORS.cobble, .95)}" stroke-width="1" d="M${pt.filter((_, i) => i % 2 === 0).map(q => '50 50L' + q.map(_num).join(' ')).join('M')}"/>`; }
  if (g === 'skull') { const b = shade(COLORS.cobble, 1.24); o += roundel() + `<path fill="${ink}" d="M50 29C36 29 29 38 30 48C30 54 34 57 38 59V69H62V59C66 57 70 54 70 48C71 38 64 29 50 29Z"/><path fill="${b}" d="M35 48a5.6 6 0 1 0 11.200 0a5.6 6 0 1 0 -11.2 0ZM53.800 48a5.6 6 0 1 0 11.200 0a5.6 6 0 1 0 -11.2 0ZM50 53L53 59H47Z"/><path d="M44 62.500V69M50 62.500V69M56 62.500V69" stroke="${b}" stroke-width="1.6"/>`; }
  if (g === 'anchor') o += roundel() + `<g stroke="${ink}" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"><circle cx="50" cy="33" r="4.500"/><path d="M50 38V70M41 45H59M32 57C34 67 42 70 50 70C58 70 66 67 68 57M29 61L32 56L37 60M71 61L68 56L63 60"/></g>`;
  const x = TOPPER_EXTRAS[p.id];
  return o + (x ? x() : '');
}
// Flat top-down art for one topper, drawn into a square of side s at (x, y) and turned by rot quarter-turns.
// Used by the 2D board, the isometric board (mapped onto the top face) and the thumbnails.
const _artCache = new Map();
function glyph(p, x, y, s, rot) {
  let a = _artCache.get(p.id);
  if (a == null) { a = topperArt(p); _artCache.set(p.id, a); }
  const tf = [(x || y) && `translate(${x} ${y})`, s !== 100 && `scale(${s / 100})`, `rotate(${(rot || 0) * 90} 50 50)`].filter(Boolean).join(' ');
  return `<g transform="${tf}">${a}</g>`;
}

// ---------- thumbnails ----------
// Every part is modelled once, as a list of solids standing on the ground, and drawn twice: 'iso' (seen from the front
// left, above) and 'top' (from straight above). Units: 1 = one 6in riser. x runs to the lower right of the picture, y to
// the lower left, z up, so the faces you see are the "front" (y = y1), the "right" (x = x1) and the top.
const SLOT = '#1d1c1a', FRONT = .84, RIGHT = .62, TOP = 1.1;   // how light each face is
const EDGE = ' stroke="rgba(0,0,0,.38)" stroke-width=".7" stroke-linejoin="round"';
const GOTHIC = (cx, w, spring, n) => {   // pointed arch outline (u, v), anticlockwise from the bottom left
  const L = cx - w / 2, R = cx + w / 2, o = [[L, 0]];
  for (let i = 0; i <= n; i++) { const a = i / n * Math.PI / 3; o.push([R - w * Math.cos(a), spring + w * Math.sin(a)]); }
  for (let i = n - 1; i >= 0; i--) { const a = i / n * Math.PI / 3; o.push([L + w * Math.cos(a), spring + w * Math.sin(a)]); }
  o.push([R, 0]); return o;
};
// turn = how far the part is turned, in degrees. 45 is the classic isometric view; straight walls use WALL_TURN, which shows more of their face.
const WALL_TURN = 27;
// tilt = how far the camera looks down: 35.264 is the classic isometric view. With plan set, the part is seen from straight above.
const ISO_TILT = 35.2643897;
// high = stretches heights (the board uses it so that walls end level with the floor beside them).
// catcher = a list. When given, every 3D point goes into it and stands in the drawing as its number, all faces are kept and no light is applied;
// the WebGL board (glboard.js) turns such a drawing back into 3D shapes.
function modeller(plan, S, ox, oy, turn, tilt, high, catcher) {
  const A = (turn == null ? (plan ? 0 : 45) : turn) * Math.PI / 180, T = (tilt == null ? ISO_TILT : tilt) * Math.PI / 180, K = 1.2247449, cA = Math.cos(A), sA = Math.sin(A), KS = K * Math.sin(T), ZS = high || 1, KC = K * Math.cos(T) * ZS;
  const box = [1e9, 1e9, -1e9, -1e9], size = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9], solids = [];
  const P = catcher ? (x, y, z) => { catcher.push([x, y, z * ZS]); return [catcher.length - 1, 0]; } : (x, y, z) => { const q = plan ? [ox + (x * cA - y * sA) * S, oy + (x * sA + y * cA) * S] : [ox + (x * cA - y * sA) * K * S, oy + (x * sA + y * cA) * KS * S - z * KC * S];
    box[0] = Math.min(box[0], q[0]); box[1] = Math.min(box[1], q[1]); box[2] = Math.max(box[2], q[0]); box[3] = Math.max(box[3], q[1]);
    [x, y, z].forEach((v, i) => { size[i] = Math.min(size[i], v); size[i + 3] = Math.max(size[i + 3], v); }); return q; };
  // Which way a surface with outward direction n = [x, y, z] faces: above 0 = towards the viewer
  const toward = (nx, ny, nz) => catcher ? 1 : plan ? (nz || 0) : (nx * sA + ny * cA) * Math.cos(T) + (nz || 0) / ZS * Math.sin(T);
  // Light comes from the left of the picture, whichever way the part is turned
  const across = n => n[0] * cA - n[1] * sA, lit = n => catcher ? .73 : .73 - .11 * Math.max(-1, Math.min(1, across(n) * 2.3)), litSoft = n => catcher ? .73 : .73 - .1556 * across(n);
  const face = (pts, fill, line) => `<path d="${_d(pts)}" fill="${fill}"${line === false ? '' : EDGE}/>`;
  const M = { plan, P, face, toward, lit, litSoft };
  if (catcher) M.curved = (w, u, v, bend) => { Object.assign(catcher[w[0]], { u, v, bend }); };   // a point on a curved face also remembers its place on the unrolled face
  let group = 0;
  M.add = (b, draw) => { solids.push({ b, draw, group }); };
  // Everything added from here on belongs to the next separate piece (see boardPieces)
  M.split = () => { group++; };
  // A flat upright face you can decorate. u runs left to right as seen from outside, v is height. shift = how a point set back into the face appears to move.
  const wallFace = (at, w, n) => { const U = [n[1], -n[0]], sx = v => (v[0] * cA - v[1] * sA) * K, sy = v => (v[0] * sA + v[1] * cA) * KS, I = [-n[0], -n[1]], d = sx(I) / (Math.abs(sx(U)) < 1e-6 ? 1e-6 : sx(U)), l = lit(n);
    return { at, w, n, shift: catcher ? [0, 0] : [d, (d * sy(U) - sy(I)) / KC], lit: () => l, seen: !plan && toward(n[0], n[1], 0) > 1e-6 }; };
  M.wallFace = wallFace;
  M.sides = (x0, y0, x1, y1) => ({
    front: wallFace((u, v) => P(x0 + u, y1, v), x1 - x0, [0, 1]), right: wallFace((u, v) => P(x1, y1 - u, v), y1 - y0, [1, 0]),
    back: wallFace((u, v) => P(x1 - u, y0, v), x1 - x0, [0, -1]), left: wallFace((u, v) => P(x0, y0 + u, v), y1 - y0, [-1, 0]) });
  const map = (f, pts) => pts && pts.map(q => f.at(q[0], q[1]));
  const mid = pts => pts.reduce((a, q) => a + q[0], 0) / pts.length;
  // Stonework over a face, trimmed to the convex polygon reg (u, v)
  M.stone = (f, reg, col, seed, o) => {
    o = o || {}; if (M.light) return lightStone(f, reg, col, o); const w = inkwell(), us = reg.map(q => q[0]), vs = reg.map(q => q[1]);
    if (!o.bare) w.add(shade(col, f.lit(mid(reg)) * .62), map(f, reg));
    bricks(Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs), seed, o.row || .078, o.brick || .15, o.gap || .013, (b, t) => { const c = clipConvex(b, reg); if (c) w.add(shade(col, f.lit(mid(c)) * TONES[t] * 1.04), map(f, f.curve ? densify(c) : c)); });
    return w.svg();
  };
  // The quick version for a board that is being turned: one plain face with its courses ruled across, instead of every stone
  const lightStone = (f, reg, col, o) => {
    if (o.bare) return ''; const l = f.lit(mid(reg)), row = (o.row || .078) * 2, vs = reg.map(q => q[1]), us = reg.map(q => q[0]), a = Math.min(...us), b = Math.max(...us), top = Math.max(...vs); let d = '';
    if (!f.curve) for (let v = Math.min(...vs) + row; v < top - .02; v += row) d += 'M' + f.at(a, v).map(_num).join(' ') + 'L' + f.at(b, v).map(_num).join(' ');
    return `<path fill="${shade(col, l * .94)}" d="${_d(map(f, reg))}"${o.noLine ? '' : EDGE}/>` + (d && reg.length === 4 && reg[0][1] === reg[1][1] && reg[2][1] === reg[3][1] ? `<path d="${d}" fill="none" stroke="${shade(col, l * .7)}" stroke-width=".8"/>` : '');
  };
  const densify = c => c.flatMap((q, i) => { const n = c[(i + 1) % c.length], k = Math.ceil(Math.abs(n[0] - q[0]) / .06); return Array.from({ length: Math.max(1, k) }, (_, j) => [q[0] + (n[0] - q[0]) * j / Math.max(1, k), q[1] + (n[1] - q[1]) * j / Math.max(1, k)]); });
  // A pointed arch with a ring of voussoirs round a recess. o.fill: 'brick' | 'door' | 'bars'; o.reg trims it (half arches at a wall's end).
  M.arch = (f, cx, w, spring, col, o) => {
    o = o || {}; const t = o.t || .03, reg = o.reg || _sq(0, 0, f.w, 9), cut = a => a && clipConvex(a, reg), out = inkwell(), lit = f.lit(cx);
    const A = GOTHIC(cx, w + 2 * t, spring, 6), B = GOTHIC(cx, w, spring, 6);
    if (M.light) { out.add(shade(col, lit * 1.16), map(f, cut(A))); out.add(shade(col, lit * .55), map(f, cut(B))); return out.svg(); }
    out.add(shade(col, lit * .45), map(f, cut(A)));
    const jamb = (a, b) => { const n = Math.max(1, Math.round(spring / .045)); return Array.from({ length: n }, (_, i) => [[a, spring * i / n + .004], [b, spring * i / n + .004], [b, spring * (i + 1) / n - .004], [a, spring * (i + 1) / n - .004]]); };
    jamb(cx - w / 2 - t, cx - w / 2).concat(jamb(cx + w / 2, cx + w / 2 + t)).forEach((q, i) => out.add(shade(col, lit * (i % 2 ? 1.22 : 1.1)), map(f, cut(q))));
    for (let i = 1; i < A.length - 2; i++) { const g = .1, mix = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; out.add(shade(col, lit * (i % 2 ? 1.24 : 1.1)), map(f, cut([mix(A[i], A[i + 1], g), mix(A[i], A[i + 1], 1 - g), mix(B[i], B[i + 1], 1 - g), mix(B[i], B[i + 1], g)]))); }
    out.add(shade(col, lit * .36), map(f, cut(B)));                       // the shaded side of the recess
    const dp = o.depth || .028, back = cut(clipConvex(B.map(q => [q[0] + f.shift[0] * dp, q[1] + f.shift[1] * dp]), B));
    let s = out.svg();
    if (!back) return s;
    if (o.fill === 'door') {
      const wood = inkwell(); wood.add(shade(COLORS.planks, lit * .55), map(f, back));
      for (let i = 0; i < 4; i++) wood.add(shade(COLORS.planks, lit * (i % 2 ? 1.02 : 1.18)), map(f, clipConvex(_sq(cx - w / 2 + dp + i * w / 4 + .003, 0, cx - w / 2 + dp + (i + 1) * w / 4 - .003, 1), back)));
      [.1, .27].forEach(v => wood.add(PART_COL.ink, map(f, clipConvex(_sq(0, v, 9, v + .016), back))));
      s += wood.svg();
    } else if (o.fill === 'bars') {
      const iron = inkwell(); iron.add(PART_COL.ink, map(f, back));
      for (let i = 0; i < 5; i++) { const u = cx - w / 2 + dp + (i + .3) * w / 5; iron.add(shade(PART_COL.pipe, lit * 1.05), map(f, clipConvex(_sq(u, 0, u + w * .1, 1), back))); }
      [.1, .22, .34].forEach(v => iron.add(shade(PART_COL.pipe, lit * .85), map(f, clipConvex(_sq(0, v, 9, v + .016), back))));
      s += iron.svg();
    } else s += M.stone(f, back, shade(col, .9), 5, { row: .055, brick: .1, gap: .01 });
    return s;
  };
  // A disc on a face (as a polygon, so it follows the projection)
  M.disc = (f, cu, cv, r, fill, line) => face(map(f, _circ(cu, cv, r, 22)), fill, line);
  M.quad = (f, u0, v0, u1, v1, fill, line) => face(map(f, _sq(u0, v0, u1, v1)), fill, line);
  // The iron ring on each pillar
  M.ring = (f, u, v, col) => { if (M.light) return ''; const c = shade(PART_COL.pipe, f.lit(u) * .55), q = f.at(u, v), pt = _circ(u, v, .017, 12); return `<path d="${_d(map(f, pt))}" fill="none" stroke="${c}" stroke-width="1.1"/>` + `<circle cx="${_num(q[0])}" cy="${_num(q[1] - 2)}" r=".9" fill="${c}"/>`; };
  // openLOCK clip slots: three small openings low on a face, centred on each u. Measured on the printed parts' STL files (1 unit = 6 inches):
  // 5 to 9 mm above the base, 3.4 mm wide, 5.2 mm apart, in the middle of every 3 inches of face. The small icons keep their slightly larger slots.
  M.slots = (f, us) => { if (M.light) return ''; const [step, half, z0, z1] = M.exact ? [.034, .0115, .033, .059] : [.036, .014, .045, .085];
    return us.map(u => [-1, 0, 1].map(i => M.quad(f, u + i * step - half, z0, u + i * step + half, z1, SLOT, false)).join('')).join(''); };
  // A box. o.stone = seed for stonework on its upright faces; o.flat = names of faces left smooth (the backs that meet a riser);
  // o.front / o.right / o.back / o.left(face) add art to that face; o.skip = faces not drawn; o.top() adds art to the lid.
  M.box = (x0, y0, z0, x1, y1, z1, col, o) => {
    o = o || {}; const flat = o.flat || [], skip = o.skip || [];
    M.add([x0, y0, z0, x1, y1, z1], () => {
      let s = ''; const F = M.sides(x0, y0, x1, y1);
      ['front', 'right', 'back', 'left'].forEach((k, i) => { const f = F[k]; if (!f.seen || skip.includes(k)) return;
        const reg = _sq(0, z0, f.w, z1);
        s += o.stone != null && !flat.includes(k) ? M.stone(f, reg, col, o.stone + i * 7, o) + (o.noLine || M.light ? '' : face(map(f, reg), 'none')) : face(map(f, reg), shade(col, f.lit())); });
      ['front', 'right', 'back', 'left'].forEach(k => { if (F[k].seen && o[k]) s += o[k](F[k]); });
      if (!o.noTop) s += face([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], shade(col, (o.lid || TOP) + (plan ? (z1 - .4) * .25 : 0)));
      return s + (o.top ? o.top() : '');
    }, true);
  };
  M.pyramid = (x0, y0, x1, y1, z, hp, col, h = high ? hp * 1.2 / ZS : hp) => M.add([x0, y0, z, x1, y1, z + h], () => { const c = P((x0 + x1) / 2, (y0 + y1) / 2, z + h), a = P(x0, y0, z), b = P(x1, y0, z), d = P(x1, y1, z), e = P(x0, y1, z), w = (x1 - x0) / 2;
    return [[a, b, 0, -1, 1.1], [e, a, -1, 0, 1.35], [b, d, 1, 0, .75], [d, e, 0, 1, .95]].map(([p, q, nx, ny, t]) => plan ? face([p, q, c], shade(col, t), false) : toward(nx * h, ny * h, w) > 0 ? face([p, q, c], shade(col, .62 + (lit([nx, ny]) - .62) / .22 * .38)) : '').join(''); });
  // A pillar with an overhanging cap and a pointed finial. o.wall = [face, line, height]: the wall it stands against, so only what
  // sticks out is drawn up to the wall's height: 'y' means the wall fills y0 to line, 'x' means it fills x0 to line.
  M.pillar = (x0, y0, x1, y1, h, col, seed, o) => {
    o = o || {}; const e = .02, put = { stone: seed, brick: .12, noTop: !o.broken, front: o.front, right: o.right };
    if (o.wall && M.exact) { const [ax, line, wh] = o.wall;
      if (ax === 'y') { M.box(x0, line, 0, x1, y1, h, col, put); if (h > wh) M.box(x0, y0, wh, x1, line, h, col, { stone: seed, brick: .12, noTop: !o.broken, noLine: true }); }
      else { M.box(line, y0, 0, x1, y1, h, col, put); if (h > wh) M.box(x0, y0, wh, line, y1, h, col, { stone: seed, brick: .12, noTop: !o.broken, noLine: true }); }
    } else M.box(x0 - (o.wall && o.wall[0] === 'x' ? .004 : 0), y0 - (o.wall && o.wall[0] === 'y' ? .004 : 0), 0, x1, y1, h, col, put);   // the approved icons draw pillars at full depth, which only works from the front
    if (o.broken && o.wall && M.exact) M.box(x0, y0, h, x1, o.wall[1], h + .004, col);
    if (o.broken) { const w = (x1 - x0) / 3; [.05, .025, .0].forEach((k, i) => { if (k) M.box(x0 + i * w, y0, h, x0 + (i + 1) * w, y1 - i * .03, h + k, shade(col, 1.03)); }); return; }
    M.box(x0 - e, y0 - e, h, x1 + e, y1 + e, h + .05, shade(col, 1.05));
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2; M.pyramid(mx - .045, my - .045, mx + .045, my + .045, h + .05, .085, shade(col, 1.1));
  };
  // Coping stones along the top of a wall. axis 'x' or 'y'; a..b along it; c..d across it.
  M.coping = (axis, a, b, c, d, z, col, seed, spikes) => {
    if (M.light) {   // one strip instead of separate stones, with all its spikes in a few shapes
      const n = Math.max(1, Math.round((b - a) / .115)), w = (b - a) / n, q = axis === 'x' ? [a, c, b, d] : [c, a, d, b], k = .026, h = .054 / ZS, z1 = z + .038;
      M.box(q[0], q[1], z, q[2], q[3], z1, col, { top: () => { if (!spikes) return ''; const out = inkwell();
        for (let i = 0; i < n; i++) { const t = a + (i + .5) * w, m = (c + d) / 2, [x, y] = axis === 'x' ? [t, m] : [m, t], tip = P(x, y, z1 + h), v = [[-k, -k], [k, -k], [k, k], [-k, k]].map(e => P(x + e[0], y + e[1], z1));
          [[0, -1], [1, 0], [0, 1], [-1, 0]].forEach((e, j) => { if (toward(e[0] * h, e[1] * h, k) > 0) out.add(shade(col, .62 + (lit(e) - .62) / .22 * .38), [v[j], v[(j + 1) % 4], tip]); }); }
        return out.svg(); } }); return; }
    const n = Math.max(1, Math.round((b - a) / (spikes ? .115 : .085))), w = (b - a) / n, r = rnd(seed + 21); r();
    for (let i = 0; i < n; i++) { const h = .028 + r() * .02, u0 = a + i * w + .003, u1 = a + (i + 1) * w - .003, cc = shade(col, .97 + r() * .1), q = axis === 'x' ? [u0, c, u1, d] : [c, u0, d, u1];
      M.box(q[0], q[1], z, q[2], q[3], z + h, cc);
      if (spikes) { const mx = (q[0] + q[2]) / 2, my = (q[1] + q[3]) / 2; M.pyramid(mx - .026, my - .026, mx + .026, my + .026, z + h, .045, cc); } }
  };
  // A hollow frame (risers, booster rings) from an outer and an inner plan outline.
  M.frame = (outer, inner, z1, col, o) => {
    o = o || {}; const edges = pg => { const area = pg.reduce((a, p, i) => { const q = pg[(i + 1) % pg.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0), sg = area > 0 ? 1 : -1; return pg.map((p, i) => { const q = pg[(i + 1) % pg.length], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy); return { p, q, l, n: [sg * dy / l, -sg * dx / l] }; }).filter(e => e.l > 1e-9); };
    const wall = (e, f) => { const c = shade(col, f), s = e.l > .15 ? EDGE : ` stroke="${c}" stroke-width=".5"`; return `<path d="${_d([P(...e.p, 0), P(...e.q, 0), P(...e.q, z1), P(...e.p, z1)])}" fill="${c}"${s}/>`; };
    const seen = (e, k) => k * toward(e.n[0], e.n[1], 0) > 1e-6, deep = e => toward((e.p[0] + e.q[0]) / 2, (e.p[1] + e.q[1]) / 2, 0);
    M.add([0, 0, 0, 1, 1, z1], () => {
      let s = '';
      if (!plan) s += edges(inner).filter(e => seen(e, -1)).map(e => wall(e, .42 + .2 * Math.max(0, Math.min(1, .5 + across(e.n) * .7072)))).join('') + (o.inside ? o.inside() : '') + edges(outer).filter(e => seen(e, 1)).sort((a, b) => deep(a) - deep(b)).map(e => wall(e, litSoft(e.n))).join('');
      else if (o.inside) s += o.inside();
      return s + `<path fill-rule="evenodd" fill="${shade(col, 1.14)}"${EDGE} d="${_d(outer.map(q => P(q[0], q[1], z1)))}${_d(inner.map(q => P(q[0], q[1], z1)))}"/>` + (o.over ? o.over() : '');
    });
  };
  // The visible upright sides of a slab, without a line at every facet of a curve
  M.skirt = (pg, z, fill) => {
    const base = [], es = pg.map((p, i) => { const q = pg[(i + 1) % pg.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); return { p, q, l, n: [(q[1] - p[1]) / l, -(q[0] - p[0]) / l] }; }).filter(e => e.l > 1e-9 && toward(e.n[0], e.n[1], 0) > 1e-6);
    return es.map(e => { const c = fill(e.n), long = e.l > .15; if (!long) base.push(`M${P(...e.p, 0).map(_num).join(' ')}L${P(...e.q, 0).map(_num).join(' ')}`);
      return `<path d="${_d([P(...e.p, 0), P(...e.q, 0), P(...e.q, z), P(...e.p, z)])}" fill="${c}"${long ? EDGE : ` stroke="${c}" stroke-width=".5"`}/>`; }).join('') + (base.length ? `<path d="${base.join('')}" fill="none"${EDGE}/>` : '');
  };
  // One loose box drawn straight away (used inside frames)
  M.block = (x0, y0, z0, x1, y1, z1, col) => { const F = M.sides(x0, y0, x1, y1); return ['front', 'right', 'back', 'left'].map(k => F[k].seen ? M.quad(F[k], 0, z0, F[k].w, z1, shade(col, F[k].lit())) : '').join('') + face([P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)], shade(col, TOP)); };
  // Draws all solids, back to front: for boxes that don't overlap, whichever is nearer the viewer along x, y or z goes on top.
  M.svg = which => {
    const all = solids, list = which == null ? all : all.filter(q => q.group === which); return drawSolids(list);
  };
  M.each = () => solids.map(q => q.draw());   // one drawing per solid, unsorted
  const drawSolids = solids => {
    const n = solids.length, after = solids.map(() => []), wait = solids.map(() => 0), E = 1e-6, key = s => plan ? s.b[5] : ((s.b[0] + s.b[3]) * sA + (s.b[1] + s.b[4]) * cA) * Math.SQRT2 + s.b[2] + s.b[5];
    if (plan) return solids.map((s, i) => ({ s, i })).sort((a, b) => key(a.s) - key(b.s) || a.i - b.i).map(q => q.s.draw()).join('');
    const hits = (a, b) => { const f = q => { const v = [[0, 1], [3, 1], [0, 4], [3, 4]].map(([i, j]) => q[i] * cA - q[j] * sA); return [Math.min(...v), Math.max(...v)]; }, A = f(a), B = f(b); return A[0] < B[1] - E && B[0] < A[1] - E; };   // do they share any horizontal extent on screen?
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) { const a = solids[i].b, b = solids[j].b; if (!hits(a, b)) continue;
      const before = (p, q) => (sA > E && p[3] <= q[0] + E) || (sA < -E && q[3] <= p[0] + E) || (cA > E && p[4] <= q[1] + E) || (cA < -E && q[4] <= p[1] + E) || p[5] <= q[2] + E, ab = before(a, b), ba = before(b, a);
      if (ab && !ba) { after[i].push(j); wait[j]++; } else if (ba && !ab) { after[j].push(i); wait[i]++; } }
    const done = solids.map(() => false), out = [];
    while (out.length < n) { let k = -1; for (let i = 0; i < n; i++) if (!done[i] && wait[i] <= 0 && (k < 0 || key(solids[i]) < key(solids[k]))) k = i;
      if (k < 0) for (let i = 0; i < n; i++) if (!done[i] && (k < 0 || key(solids[i]) < key(solids[k]))) k = i;
      done[k] = true; out.push(solids[k].draw()); after[k].forEach(j => wait[j]--); }
    return out.join('');
  };
  M.bounds = box; M.size = size; M.solids = solids;
  return M;
}

const WALL_H = .6, WALL_T = .12, WALL_P = .06;   // wall height, wall thickness, how far pillars stand out
// --- risers, booster rings
function modelFrame(M, p) {
  const booster = p.kind === 'booster', board = p.id === 'riserBoard', col = booster ? PART_COL.booster : board ? PART_COL.board : PART_COL.riser, H = booster ? .1 : board ? .17 : .42, m = booster ? .085 : .07;
  const outer = p.round ? roundOutline(0, 0, 1, 1, 0, ROUND_R, 14) : _sq(0, 0, 1, 1), inner = p.round ? roundOutline(m, m, 1 - m, 1 - m, 0, ROUND_R - m, 14) : _sq(m, m, 1 - m, 1 - m);
  const spots = M.exact ? [.25, .75] : [.27, .73], bh = board ? H * .75 : .11, bd = board ? .1 : .075;
  M.frame(outer, inner, H, col, {
    // clip housings on the inside of the walls
    inside: booster ? null : () => { const c = shade(col, .92), b = [];
      spots.forEach(u => { if (!(p.round && u > .5)) b.push([u - .1, m, u + .1, m + bd]); b.push([m, u - .1, m + bd, u + .1], [u - .1, 1 - m - bd, u + .1, 1 - m]); if (!(p.round && u < .5)) b.push([1 - m - bd, u - .1, 1 - m, u + .1]); });
      return b.map(q => ({ q, d: M.toward(q[0] + q[2], q[1] + q[3], 0) })).sort((a, z) => a.d - z.d).map(({ q }) => M.block(q[0], q[1], 0, q[2], q[3], bh, c)).join(''); },
    over: () => { let s = '';
      // corner filled with stone, so a round riser can stand on a square one
      if (p.fill) { const fc = p.fill === 'flag' ? '#a9a59a' : COLORS.cobble, bx = _sq(0, 0, 1, 1), c = [1 - ROUND_R, ROUND_R], w = inkwell(), r = rnd(p.fill === 'flag' ? 4 : 9), up = a => a && a.map(q => M.P(q[0], q[1], H)), step = p.fill === 'flag' ? .1 : .068;
        w.add(shade(fc, .6), up(spandrel(0, 0, 1, 1, 0, ROUND_R, 14)));
        for (let q = ROUND_R, j = 0; q < .86; q += step, j++) for (let a = -(j & 1 ? .08 : 0); a < Math.PI / 2;) { const da = (p.fill === 'flag' ? .24 : .13) * (.8 + r() * .4), at = (t, d) => [c[0] + d * Math.sin(t), c[1] - d * Math.cos(t)], g = .008; w.add(shade(fc, TONES[Math.floor(r() * 4)] * 1.06), up(clipConvex([at(a + g, q + g), at(a + da - g, q + g), at(a + da - g, q + step - g), at(a + g, q + step - g)], bx))); a += da; }
        s += w.svg() + `<path d="${_d(up(spandrel(0, 0, 1, 1, 0, ROUND_R, 14)))}" fill="none"${EDGE}/>`; }
      // locating tabs along the top edge
      const tb = booster ? .035 : .03, a = .37, b = .63, w = m * .55, tabs = p.pegs ? [[.4, 0, .6, m], [.4, 1 - m, .6, 1]] : [[a, m - w, b, m], [m - w, a, m, b], [a, 1 - m, b, 1 - m + w], [1 - m, a, 1 - m + w, b]];
      if (p.round) { tabs[0][0] = .12; tabs[0][2] = .36; tabs[3][1] = .64; tabs[3][3] = .88; }
      if (p.fill) { tabs[0][0] = .1; tabs[0][2] = .34; tabs[3][1] = .66; tabs[3][3] = .9; }
      tabs.sort((q, t) => M.toward(q[0] + q[2] - t[0] - t[2], q[1] + q[3] - t[1] - t[3], 0)).forEach(t => { s += M.block(t[0], t[1], H, t[2], t[3], H + (p.pegs ? .07 : tb), p.pegs ? shade(col, .92) : col); });
      // openLOCK clip slots: three small openings low on each outer face
      if (!booster) { const F = M.sides(0, 0, 1, 1); Object.keys(F).forEach(k => { if (F[k].seen) s += M.slots(F[k], spots.filter(u => !(p.round && ((k === 'right' && u > .5) || (k === 'back' && u < .5))))); }); }
      return s; }
  });
}
// --- straight retaining walls
function modelWall(M, p) {
  const col = PART_COL.wall, cf1 = p.id === 'wallCF1' || p.id === 'wallDrain', W = p.half ? .5 : 1, T = WALL_T, H = WALL_H, y1 = T + WALL_P, seed = 3 + (parseInt(p.label, 10) || (p.label === 'T' ? 8 : 0));
  const holes = p.half ? [.25] : [.25, .75], back = { flat: ['back'], back: f => M.slots(f, holes) };   // smooth back with clip slots
  const plaque = (f, u, v) => M.quad(f, u - .025, v - .025, u + .025, v + .025, shade(col, FRONT * 1.2)) + M.disc(f, u, v, .011, shade(col, FRONT * .5), false);
  if (cf1) {
    const bt = [[.18, .36], [.64, .82]];
    M.box(0, 0, 0, W, T, H, col, { ...back, stone: seed, noTop: true, front: f => {
      let s = plaque(f, .08, .4) + plaque(f, .93, .4);
      if (p.id === 'wallDrain') { const w = inkwell(), n = 14; w.add(shade(col, .34), _circ(.5, .25, .165, 24).map(q => f.at(...q)));
        for (let i = 0; i < n; i++) { const a = i / n * 6.2832 + .04, b = (i + 1) / n * 6.2832 - .04, at = (t, r) => f.at(.5 + r * Math.cos(t), .25 + r * Math.sin(t)); w.add(shade(col, FRONT * (i % 2 ? 1.24 : 1.08)), [at(a, .118), at(b, .118), at(b, .162), at(a, .162)]); }
        s += w.svg() + M.disc(f, .5, .25, .112, PART_COL.ink, false);
        const iron = shade(PART_COL.pipe, .95), hole = _circ(.5, .25, .108, 24), bars = inkwell();
        for (let i = -2; i <= 2; i++) bars.add(iron, clipConvex(_sq(.5 + i * .042 - .011, 0, .5 + i * .042 + .011, 1), hole).map(q => f.at(...q)));
        [.2, .3].forEach(v => bars.add(shade(iron, .85), clipConvex(_sq(0, v - .009, 1, v + .009), hole).map(q => f.at(...q))));
        s += bars.svg();
      } else s += M.disc(f, .5, .3, .042, shade(col, FRONT * 1.2)) + M.disc(f, .5, .3, .028, PART_COL.ink, false) + plaque(f, .5, .46);
      return s; } });
    M.coping('x', 0, W, -.004, T + .012, H, col, seed);
    const foot = shade(col, 1.05); [[0, .18], [.36, .64], [.82, 1]].forEach(([a, b], i) => { if (p.id !== 'wallDrain' || i !== 1) M.box(a, T, 0, b, T + .022, .075, foot, { stone: 2 + i, brick: .1, row: .075 }); });
    bt.forEach(([a, b], i) => {
      M.box(a, T, 0, b, y1, .4, col, { stone: 11 + i, noTop: true, brick: .1, front: f => M.arch(f, (b - a) / 2, .085, .17, col, { t: .022, depth: .02 }) });
      const c2 = shade(col, 1.06), e = .018;   // little pitched roof over the buttress
      M.add([a - e, T, .4, b + e, y1 + e, .5], () => { const q = (x, t) => M.P(x, T + t * (WALL_P + e), .5 - t * .07); let s = '';
        if (!M.plan) { if (M.toward(0, 1, 0) > 0) s += M.face([M.P(a - e, y1 + e, .4), M.P(b + e, y1 + e, .4), q(b + e, 1), q(a - e, 1)], shade(c2, M.lit([0, 1])));
          [[a - e, -1], [b + e, 1]].forEach(([x, n]) => { if (M.toward(n, 0, 0) > 0) s += M.face([M.P(x, y1 + e, .4), M.P(x, T, .4), q(x, 0), q(x, 1)], shade(c2, M.lit([n, 0]))); }); }
        const n = 4, w = (b - a + 2 * e) / n; for (let k = 0; k < n; k++) s += M.face([q(a - e + k * w, 0), q(a - e + (k + 1) * w, 0), q(a - e + (k + 1) * w, 1), q(a - e + k * w, 1)], shade(c2, k % 2 ? 1.02 : 1.14)); return s; });
    });
    return;
  }
  // City Foundations 2 walls: tall pillars, a pointed arch between them, half arches running off each end
  const trans = p.label === 'T', pil = p.half ? [[.155, .345]] : [[.14, .32], [.68, .86]], fill = { wall04: 'door', wall05: 'bars' }[p.id] || 'brick';
  M.box(0, 0, 0, W, T, H, col, { ...back, stone: seed, noTop: true, front: f => {
    const reg = _sq(0, 0, W, H); let s = '';
    if (!p.half) { if (fill === 'door') s += [[.345, .375], [.625, .655]].map(q => M.quad(f, q[0], 0, q[1], .5, shade(COLORS.planks, FRONT))).join('') + M.quad(f, .335, .5, .665, .535, shade(COLORS.planks, FRONT * 1.1));
      s += M.arch(f, .5, .17, .2, col, { fill, t: .034 }); }
    if (!trans) s += M.arch(f, -.01, .17, .2, col, { reg, t: .034 }); else s += M.quad(f, .035, .28, .1, .3, shade(PART_COL.pipe, .5)) + M.quad(f, .03, .14, .105, .16, shade(PART_COL.pipe, .5));
    s += M.arch(f, W + .01, .17, .2, col, { reg, t: .034 });
    if (p.id === 'wall03') s += `<path d="M${[[.45, .16], [.56, .24]].map(q => f.at(...q).map(_num).join(' ')).join('L')}" stroke="${PART_COL.ink}" stroke-width="1.8"/>`;
    if (p.id === 'wall02') s += M.disc(f, .52, .28, .026, PART_COL.ink, false);
    return s; } });
  let c0 = 0; pil.concat([[W, W]]).forEach(([a, b], i) => { if (a - c0 > .02) M.coping('x', c0, a, 0, T + (M.exact ? 0 : .012), H, col, seed + i, true); c0 = b; });
  pil.forEach(([a, b], i) => M.pillar(a, 0, b, y1, H + (p.id === 'wall02' && i ? .02 : p.id === 'wall03' && i ? .0 : .085), col, seed + 20 + i, { broken: p.id === 'wall03' && i === 1, wall: ['y', T, H], front: f => p.id === 'wall06'
    ? M.disc(f, (b - a) / 2, .12, .062, shade(PART_COL.pipe, .9)) + M.disc(f, (b - a) / 2, .12, .042, PART_COL.ink, false)
    : M.ring(f, (b - a) / 2, .3, col) + (i ? '' : M.quad(f, .02, .13, .11, .148, shade(PART_COL.pipe, .5), false)) }));
}
// --- 6in Stair Wall: a flight coming straight out of the wall between two sloping parapets
function modelStairWall(M, p) {
  const col = PART_COL.wall, T = WALL_T, H = WALL_H, n = 8, y1 = M.board ? .004 : T, L = M.board ? .5 : .56, d = L / n, rise = H / n, sa = .35, sb = .65, pw = .085, wallRegs = _sq(0, 0, 1, H);
  if (M.board) {   // measured on the part: the steps cut right through the wall to the riser, and stick out 95 mm in all
    M.add([0, 0, 0, 1, .001, H], () => { const f = M.sides(0, 0, 1, T).back; return f.seen ? M.quad(f, 0, 0, 1, H, shade(col, f.lit())) + M.slots(f, [.25, .75]) : ''; });
    M.box(0, .001, 0, sa - pw, T, H, col, { stone: 4, noTop: true, skip: ['back', 'right'], front: f => M.arch(f, -.01, .17, .2, col, { reg: _sq(0, 0, sa - pw, H), t: .034 }) });
    M.box(sb + pw, .001, 0, 1, T, H, col, { stone: 5, noTop: true, skip: ['back', 'left'], front: f => M.arch(f, f.w + .01, .17, .2, col, { reg: _sq(0, 0, f.w, H), t: .034 }) });
  } else M.box(0, 0, 0, 1, T, H, col, { stone: 4, noTop: true, flat: ['back'], back: f => M.slots(f, [.25, .75]), front: f => M.arch(f, -.01, .17, .2, col, { reg: wallRegs, t: .034 }) + M.arch(f, 1.01, .17, .2, col, { reg: wallRegs, t: .034 }) });
  M.coping('x', 0, .085, 0, T + (M.exact ? 0 : .012), H, col, 2, true); M.coping('x', .915, 1, 0, T + (M.exact ? 0 : .012), H, col, 3, true);
  if (!M.board) M.box(sa, 0, H, sb, T, H + .004, shade(col, 1.05));
  [[.085, .265], [.735, .915]].forEach(([a, b], i) => M.pillar(a, 0, b, T + WALL_P, H + .085, col, 24 + i, { wall: ['y', T, H], front: f => M.ring(f, .09, .3, col) }));
  for (let i = 0; i < n; i++) {   // step 0 is the top one
    const y0 = y1 + i * d, z = H - i * rise, c = shade(col, 1.12);
    M.box(sa, y0, 0, sb, y0 + d, z, c, { skip: ['right', 'left', 'back'], lid: 1.2, front: f => { let s = ''; const k = i % 2 ? [.1, .2] : [.06, .16, .25]; k.forEach(u => { const a = f.at(u, z), b = f.at(u, z - rise); s += `<path d="M${a.map(_num).join(' ')}L${b.map(_num).join(' ')}" stroke="rgba(0,0,0,.4)" stroke-width=".7"/>`; }); const a = f.at(0, z - rise), b = f.at(sb - sa, z - rise); return s + `<path d="M${a.map(_num).join(' ')}L${b.map(_num).join(' ')}" stroke="rgba(0,0,0,.5)" stroke-width="1.1"/>`; } });
  }
  // sloping parapets: side walls whose tops follow the steps
  const yE = y1 + L, top = y => H + .075 - (y - y1) / L * (H - .06);
  [[sa - pw, sa], [sb, sb + pw]].forEach(([a, b], i) => {
    M.add([a, y1, 0, b, yE, H + .08], () => {
      let s = ''; const F = M.sides(a, y1, b, yE), R = F.right, Q = F.left, reg = [[0, 0], [L, 0], [L, top(y1)], [0, top(yE)]], regL = [[0, 0], [L, 0], [L, top(yE)], [0, top(y1)]];
      if (R.seen) { s += M.stone(R, reg, col, 31 + i); if (i) s += M.arch(R, L - .13, .15, .15, col, { t: .03 }); s += M.face(reg.map(q => R.at(...q)), 'none'); }
      if (Q.seen) { s += M.stone(Q, regL, col, 33 + i); if (!i) s += M.arch(Q, .13, .15, .15, col, { t: .03 }); s += M.face(regL.map(q => Q.at(...q)), 'none'); }
      if (F.back.seen) s += M.quad(F.back, 0, 0, b - a, top(y1), shade(col, F.back.lit()));
      const k = 6; for (let j = 0; j < k; j++) { const y0 = y1 + j * L / k, y2 = y0 + L / k, o = .012, q = (x, y) => M.P(x, y, top(y) + .012);   // coping blocks with a stud on each
        s += M.face([q(a - o, y0), q(b + o, y0), q(b + o, y2), q(a - o, y2)], shade(col, j % 2 ? 1.2 : 1.32)); const cx = (a + b) / 2, cy = (y0 + y2) / 2; s += M.face([q(cx - .018, cy), q(cx, cy - .018), q(cx + .018, cy), q(cx, cy + .018)], shade(col, .95), false); }
      return s;
    });
    M.box(a - .012, yE, 0, b + .012, yE + .1, .15, col, { stone: 41 + i, brick: .09, noTop: true });
    M.box(a - .026, yE - .0, .15, b + .026, yE + .114, .185, shade(col, 1.1));
    M.pyramid((a + b) / 2 - .032, yE + .025, (a + b) / 2 + .032, yE + .089, .185, .06, shade(col, 1.1));
  });
}
// --- 6in Stairs: a flight running along the wall, with a landing half way
function modelStairsAlong(M, p) {
  const col = PART_COL.wall, T = .1, D = .3, E = M.board ? .29 : .24, H = WALL_H;
  M.box(0, 0, 0, 1, T, H, col, { stone: 4, noTop: true, flat: ['back'], back: f => M.slots(f, [.25, .75]), front: f => M.disc(f, .77, .4, .036, shade(col, 1.0)) + M.disc(f, .77, .4, .023, PART_COL.ink, false) + M.quad(f, .9, .37, .95, .42, shade(col, 1.0)) });
  M.coping('x', E, 1, -.004, T + .01, H, col, 3);
  M.box(0, 0, H, E, T, H + .029, col);   // the wall under the back of the top landing
  const cols = [[0, .24, H + .03]], n1 = 4, n2 = 6, r = (H + .03) / (n1 + n2 + .0);   // [x0, x1, height] of each tread
  for (let i = 1; i < n1; i++) cols.push([.24 + (i - 1) * .05, .24 + i * .05, H + .03 - i * r]);
  cols.push([.39, .57, H + .03 - n1 * r]);
  const x0 = .57, dx = (1 - x0) / (n2 - 1); for (let i = 1; i < n2; i++) cols.push([x0 + (i - 1) * dx, x0 + i * dx, H + .03 - (n1 + i) * r]);
  // On the board: 13 equal rises, as measured on the part (3 treads above the landing, 8 below it). The approved icon keeps its simpler steps.
  if (M.board) { const top = H + .03, up = top / 13; let x = E, n = 13; cols.length = 0; cols.push([0, x, top]);
    for (const [k, w] of [[3, .055], [1, .165], [8, .0475]]) for (let i = 0; i < k; i++) { cols.push([x, x + w, --n * up]); x += w; } }
  cols.forEach(([a, b, z], k) => M.box(a, T, 0, b, D, z, col, { skip: ['front', 'back'], left: k ? null : f => M.stone(f, _sq(0, 0, f.w, z), col, 12), lid: 1.24, top: () => { if (b - a < .1) return ''; const w = inkwell(); bricks(a, b, k ? T : 0, D, 5, .07, .085, .008, (q, t) => { const c = clipConvex(q, _sq(a, k ? T : 0, b, D)); if (c) w.add(shade(col, 1.2 * TONES[t]), c.map(v => M.P(v[0], v[1], z))); }); return `<path d="${_d([M.P(a, k ? T : 0, z), M.P(b, k ? T : 0, z), M.P(b, D, z), M.P(a, D, z)])}" fill="${shade(col, .8)}"/>` + w.svg(); } }));
  M.add([0, D, 0, 1, D + .001, H], () => { const f = M.sides(0, 0, 1, D).front; if (!f.seen) return ''; let s = '';   // one stone face across all the treads
    cols.forEach(([a, b, z]) => { s += M.stone(f, _sq(a, 0, b, z - .03), col, 9) + M.quad(f, a, z - .035, b, z, shade(col, FRONT * 1.2)); });
    s += [[.14, .23], [.36, .15], [.57, .06]].map(([u, h]) => M.arch(f, u, .1, h, col, { t: .024, depth: .02 })).join('');
    return s; });
}
// --- square corners
function modelCorner(M, p) {
  const col = PART_COL.wall, T = WALL_T, H = WALL_H, inner = p.glyph === 'cornerIn', L = !M.board ? .74 : inner ? .5 : .5 + WALL_T, [p0, p1] = !M.board ? [.26, .44] : [.21, .39], P1 = WALL_P, slot = u => f => M.slots(f, [u]), ring = f => M.ring(f, .09, .3, col);
  if (inner) {   // seen from inside the angle; the two outsides meet the risers
    M.box(0, 0, 0, L, T, H, col, { stone: 4, noTop: true, flat: ['back'], skip: ['left'], back: slot(M.board ? .25 : L - .37), front: f => M.arch(f, L + .01, .17, .2, col, { t: .034, reg: _sq(0, 0, L, H) }) });
    M.box(0, T, 0, T, L, H, col, { stone: 6, noTop: true, skip: ['left'], left: () => { const f = M.sides(0, 0, T, L).left; return M.quad(f, 0, 0, L, H, shade(col, f.lit())) + M.slots(f, [M.board ? .25 : .37]); }, right: r => M.arch(r, -.01, .17, .2, col, { t: .034, reg: _sq(0, 0, L - T, H) }) });
    M.coping('x', 0, p0 - .01, 0, T, H, col, 2, true); M.coping('x', p1 + .01, L, 0, T, H, col, 3, true); M.coping('y', T, p0 - .01, 0, T, H, col, 4, true); M.coping('y', p1 + .01, L, 0, T, H, col, 5, true);
    M.pillar(p0, 0, p1, T + P1, H + .085, col, 24, { wall: ['y', T, H], front: ring });
    M.pillar(0, p0, T + P1, p1, H + .085, col, 26, { wall: ['x', T, H], right: ring });
  } else {   // seen from outside: the corner points at you, and the insides of the two legs meet the riser
    const a = L - T, c = a - .02, mid = M.board ? (.3 + c) / 2 : .46;
    M.box(0, a, 0, c, L, H, col, { stone: 4, noTop: true, flat: ['back'], back: slot(.25), front: f => M.arch(f, mid, .17, .2, col, { t: .034, reg: _sq(0, 0, c, H) }) + M.arch(f, -.01, .17, .2, col, { t: .034, reg: _sq(0, 0, c, H) }) });
    M.coping('x', 0, .12, a, L, H, col, 2, true); M.coping('x', .3, c - .01, a, L, H, col, 3, true);
    M.pillar(.12, a, .3, L + P1, H + .085, col, 24, { wall: ['y', L, H], front: ring });
    M.split();
    M.box(a, 0, 0, L, c, H, col, { stone: 6, noTop: true, flat: ['left'], left: slot(c - .25), right: r => M.arch(r, c - mid, .17, .2, col, { t: .034, reg: _sq(0, 0, c, H) }) + M.arch(r, c + .01, .17, .2, col, { t: .034, reg: _sq(0, 0, c, H) }) });
    M.coping('y', 0, .12, a, L, H, col, 4, true); M.coping('y', .3, c - .01, a, L, H, col, 5, true);
    M.pillar(a, .12, L + P1, .3, H + .085, col, 26, { wall: ['x', L, H], right: ring });
    M.split();
    M.pillar(c, c, L + .045, L + .045, H + .03, col, 28, {});
  }
}
// --- Round Corner Wall: the curve faces the viewer, the hollow side meets the riser
function modelRoundWall(M, p) {
  const col = PART_COL.wall, T = WALL_T, tl = .1, R = M.board ? ROUND_R + T : .66, leg = M.board ? 1 - ROUND_R - tl : .16, H = WALL_H, arc = R * Math.PI / 2, W = arc + 2 * tl;
  const angle = u => Math.max(0, Math.min(Math.PI / 2, (u - tl) / R)), norm = u => [Math.sin(angle(u)), Math.cos(angle(u))];
  const pos = (u, rad) => { if (u < tl) return [u - tl, rad]; if (u > tl + arc) return [rad, tl + arc - u]; const a = (u - tl) / R; return [rad * Math.sin(a), rad * Math.cos(a)]; };
  const curve = shift => ({ curve: true, w: W, shift, at: (u, v) => { const q = pos(u, R), w = M.P(q[0], q[1], v); if (M.curved) M.curved(w, u, v, t => pos(t, R)); return w; }, lit: u => M.litSoft(norm(u)) });
  const c1 = shade(col, 1.03), slot = f => M.slots(f, [.08]), ring = f => M.ring(f, .085, .3, col);
  M.box(-tl - leg, R - T, 0, -tl, R, H, col, { stone: 3, noTop: true, flat: ['back'], back: slot }); M.box(R - T, -tl - leg, 0, R, -tl, H, col, { stone: 4, noTop: true, flat: ['left'], left: slot });
  M.pillar(-tl - .17, R - T, -tl, R + WALL_P, H + .085, col, 24, { wall: ['y', R, H], front: ring });
  M.pillar(R - T, -tl - .17, R + WALL_P, -tl, H + .085, col, 26, { wall: ['x', R, H], right: ring });
  // the curve itself, in short lengths drawn far to near; each has an outer face, a smooth inner face and one coping stone
  M.add([-tl, -tl, 0, R, R, H + .06], () => {
    const n = 12, plain = curve([0, 1]), arches = [.27, .73].map(k => ({ u: W * k, f: curve(M.wallFace(() => 0, 1, norm(W * k)).shift) }));
    return Array.from({ length: n }, (_, i) => { const a = W * i / n, b = W * (i + 1) / n, m = (a + b) / 2, q = pos(m, R - T / 2); return { i, a, b, m, d: M.toward(q[0], q[1], 0) }; }).sort((x, y) => x.d - y.d).map(({ i, a, b, m }) => {
      let s = ''; const N = norm(m), ts = [0, .25, .5, .75, 1].map(t => a + (b - a) * t), quad = (rad, z0, z1, u0, u1) => ts.map(u => M.P(...pos(u, rad), z0)).concat(ts.slice().reverse().map(u => M.P(...pos(u, rad), z1)));
      if (M.toward(-N[0], -N[1], 0) > 0) { const c = shade(col, M.litSoft([-N[0], -N[1]])); s += `<path d="${_d(quad(R - T, 0, H))}" fill="${c}" stroke="${c}" stroke-width=".6"/>`; }
      if (!M.plan && M.toward(N[0], N[1], 0) > 0) { const reg = _sq(a, 0, Math.min(W, b + .004), H); s += M.stone(plain, reg, col, 8); arches.forEach(h => { if (Math.abs(h.u - m) < .13 + (b - a) / 2) s += M.arch(h.f, h.u, .17, .2, col, { t: .034, reg }); }); }
      // coping stone and its stud
      const z = H + .03 + (i * 7 % 5) * .005, u0 = a + .003, u1 = b - .003, o = pos(u0, R + .01), e = pos(u1, R + .01), i0 = pos(u0, R - T), i1 = pos(u1, R - T);
      s += M.face(ts.map(u => M.P(...pos(u, R), H)).concat(ts.slice().reverse().map(u => M.P(...pos(u, R - T), H))), shade(col, .8), false);
      [[o, e, m], [e, i1, u1, 1], [i1, i0, m, 2], [i0, o, u0, 3]].forEach(([k, l]) => { const dx = l[0] - k[0], dy = l[1] - k[1], g = Math.hypot(dx, dy), nn = [-dy / g, dx / g]; if (!M.plan && M.toward(nn[0], nn[1], 0) > 1e-6) s += M.face([M.P(...k, H), M.P(...l, H), M.P(...l, z), M.P(...k, z)], shade(c1, M.litSoft(nn))); });
      s += M.face([M.P(...o, z), M.P(...e, z), M.P(...i1, z), M.P(...i0, z)], shade(c1, TOP));
      const c = pos(m, R - T / 2), w = .024, k = _sq(c[0] - w, c[1] - w, c[0] + w, c[1] + w), pk = M.P(c[0], c[1], z + .03);
      [[0, 1, 0, -1], [1, 2, 1, 0], [2, 3, 0, 1], [3, 0, -1, 0]].forEach(([x, y, nx, ny]) => { if (M.toward(nx * .03, ny * .03, w) > 0) s += M.face([M.P(...k[x], z), M.P(...k[y], z), pk], shade(c1, M.plan ? 1 + .25 * (ny - nx) * .7 : .62 + (M.lit([nx, ny]) - .62) / .22 * .4)); });
      return s; }).join('');
  });
  // middle pillar, turned 45 degrees so it faces outwards
  const c = Math.SQRT1_2, at = (t, o) => [(R + o) * c + t * c, (R + o) * c - t * c], hw = .09, hz = H + .06, e = .02;
  const block = (w, o0, o1, z0, z1, cl, stone) => { const k = [at(-w, o1), at(w, o1), at(w, o0), at(-w, o0)], ns = [[c, c], [c, -c], [-c, -c], [-c, c]]; let s = '';
    if (!M.plan) k.forEach((q, i) => { const l = k[(i + 1) % 4], n = ns[i], g = Math.hypot(l[0] - q[0], l[1] - q[1]), f = M.wallFace((u, v) => M.P(q[0] + (l[0] - q[0]) * u / g, q[1] + (l[1] - q[1]) * u / g, v), g, n); if (!f.seen) return;
      f.lit = () => M.litSoft(n) + .01; const reg = _sq(0, z0, g, z1); s += stone ? M.stone(f, reg, cl, 33 + i, { brick: .11 }) + M.face(reg.map(v => f.at(...v)), 'none') + (i ? '' : M.ring(f, hw, .3, cl)) : M.face(reg.map(v => f.at(...v)), shade(cl, f.lit() + .04)); });
    return s + M.face(k.map(q => M.P(q[0], q[1], z1)), shade(cl, TOP)); };
  M.add([R, R, 0, R + .1, R + .1, H + .06], () => block(hw, 0, WALL_P, 0, hz, col, true));
  M.add([.4, .4, H + .06, R + .1, R + .1, H + .2], () => { let s = block(hw + e, -T, WALL_P + e, hz, hz + .05, shade(col, 1.05));
    const k = [at(-.045, .035), at(.045, .035), at(.045, -.055), at(-.045, -.055)], m = at(0, -.01), pk = M.P(m[0], m[1], hz + .11), ns = [[c, c], [c, -c], [-c, -c], [-c, c]];
    k.forEach((q, i) => { const l = k[(i + 1) % 4], n = ns[i]; if (M.toward(n[0] * .06, n[1] * .06, .045) > 0) s += M.face([M.P(...q, hz + .05), M.P(...l, hz + .05), pk], shade(col, M.plan ? [.95, .75, 1.1, 1.3][i] : M.litSoft(n) + .16)); });
    return s; });
}
// --- Board Edging: a moulded strip with two rounded rolls; its flat back meets the board riser
function modelEdging(M, p) {
  const col = PART_COL.edge, w = .17, prof = [];   // profile across the strip: t = outward, z = up
  for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; prof.push([w - .055 + .055 * Math.cos(a), .02 + .075 * Math.sin(a)]); }
  for (let i = 0; i <= 8; i++) { const a = i / 8 * Math.PI / 2; prof.push([w - .1 + .045 * Math.cos(a), .1 + .07 * Math.sin(a)]); }
  prof.unshift([w, 0]); prof.push([0, .1], [0, 0]);
  // out = the horizontal direction the mouldings face
  const strip = (at, out) => { let s = ''; const l = M.lit(out) - .02; for (let i = 0; i < prof.length - 1; i++) { const a = prof[i], b = prof[i + 1], dt = b[0] - a[0], dz = b[1] - a[1], g = Math.hypot(dt, dz) || 1, nt = dz / g, nz = -dt / g; if (M.toward(out[0] * nt, out[1] * nt, nz) <= 1e-6) continue;
      const c = shade(col, nt < -.9 ? M.lit([-out[0], -out[1]]) : l * Math.max(0, nt) + 1.16 * Math.max(0, nz) + (nt < 0 ? .06 : 0)); s += `<path d="${_d([at(a, 0), at(a, 1), at(b, 1), at(b, 0)])}" fill="${c}" stroke="${c}" stroke-width=".5"/>`; }
    const ln = k => `M${at(prof[k], 0).map(_num).join(' ')}L${at(prof[k], 1).map(_num).join(' ')}`, seen = M.toward(out[0], out[1], 0) > 0 || M.plan; return s + `<path d="${seen ? ln(0) + ln(9) + ln(18) : ln(18) + ln(19) + ln(20)}" fill="none" stroke="rgba(0,0,0,.4)" stroke-width=".8"/>`; };
  const end = (at, n) => M.toward(n[0], n[1], 0) > 1e-6 && !M.plan ? M.face(prof.map(at), shade(col, M.lit(n) - .07)) : '';
  if (!p.corner) return M.add([0, 0, 0, 1, w, .2], () => { const b = M.sides(0, 0, 1, w).back; return strip((q, k) => M.P(k, q[0], q[1]), [0, 1]) + end(q => M.P(0, q[0], q[1]), [-1, 0]) + end(q => M.P(1, q[0], q[1]), [1, 0]) + (b.seen ? M.slots(b, [.25, .75]) : ''); });
  const i = .55, L = i + w, mitre = () => M.toward(1, 1, 0) > 0 || M.plan ? `<path d="M${prof.slice(0, 19).map(q => M.P(i + q[0], i + q[0], q[1]).map(_num).join(' ')).join('L')}" fill="none" stroke="rgba(0,0,0,.4)" stroke-width=".8"/>` : '';
  M.add([0, i, 0, L, L, .2], () => { const b = M.sides(0, i, i, L).back; return strip((q, k) => M.P(k * (i + q[0]), i + q[0], q[1]), [0, 1]) + end(q => M.P(0, i + q[0], q[1]), [-1, 0]) + (b.seen ? M.slots(b, [i * .25, i * .75]) : '') + mitre(); });
  M.add([i, 0, 0, L, i, .2], () => { const b = M.sides(i, 0, L, i).left; return strip((q, k) => M.P(i + q[0], k * (i + q[0]), q[1]), [1, 0]) + end(q => M.P(i + q[0], 0, q[1]), [0, -1]) + (b.seen ? M.slots(b, [i * .25, i * .75]) : '') + mitre(); });
}
// --- openLOCK clip: a flat body with a sprung fork at each end
function modelClip(M) {
  const col = PART_COL.clip, H = .11, half = [[.13, .4], [.13, .27], [.3, .27], [.42, .33], [.58, .33], [.72, .22], [.72, .1], [.62, .13], [.4, .13], [.3, .09], [.26, 0]];
  const right = half.concat(half.slice(0, -1).reverse().map(q => [q[0], -q[1]])), out = right.concat(right.slice().reverse().map(q => [-q[0], q[1]])).map(q => [.75 + q[0], .5 + q[1]]);
  M.add([0, 0, 0, 1.5, 1, H], () => prismSvg(out, 0, H, M.P, M.plan ? [0, 0] : [M.toward(1, 0, 0), M.toward(0, 1, 0)], n => shade(col, M.litSoft(n) - .01), shade(col, 1.12), {}) + [-1, 1].map(k => M.face([[.12 * k, -.06], [.2 * k, -.06], [.2 * k, .06], [.12 * k, .06]].map(q => M.P(.75 + q[0], .5 + q[1], H)), shade(col, .85), false)).join(''));
}
// --- Pipe: a flanged drain pipe with studs, facing the viewer
function modelPipe(M) {
  const col = PART_COL.pipe, zc = .36, n = 28;
  M.add([.14, 0, 0, .86, .72, .72], () => {
    const near = M.toward(0, 1, 0) > 0, tube = (r, y0, y1) => { let s = ''; for (let i = 0; i < n; i++) { const a = i / n * 6.28318, b = (i + 1) / n * 6.28318, m = (a + b) / 2, nx = Math.cos(m), nz = Math.sin(m); if (M.toward(nx, 0, nz) < -.07) continue; const c = shade(col, M.plan ? .7 + .5 * nz : .74 + .34 * nz + (M.lit([1, 0]) - .73) * 1.8 * nx), q = (t, y) => M.P(.5 + r * Math.cos(t), y, zc + r * Math.sin(t)); s += `<path d="${_d([q(a, y0), q(b, y0), q(b, y1), q(a, y1)])}" fill="${c}" stroke="${c}" stroke-width=".6"/>`; } return s; };
    const e = M.exact ? .6 : .7, z = e + .12; if (M.plan) return tube(.28, 0, e) + tube(.36, e, z) + `<path fill="none"${EDGE} d="${_d(_sq(.22, 0, .78, e).map(q => M.P(q[0], q[1], 0)))}${_d(_sq(.14, e, .86, z).map(q => M.P(q[0], q[1], 0)))}"/>`;
    // the open end of the pipe on face f, hole radius r
    const mouth = (f, r) => { const bore = clipConvex(_circ(.5 + f.shift[0] * .1, zc + f.shift[1] * .1, r, 28), _circ(.5, zc, r, 28)); return M.disc(f, .5, zc, r, shade(col, .42)) + (bore ? M.face(bore.map(q => f.at(...q)), PART_COL.ink, false) : ''); };
    if (!near) { const S = M.sides(0, .6, 1, 1).back, E = M.sides(0, 0, 1, 1).back; return tube(.36, .6, .72) + (S.seen ? M.disc(S, .5, zc, .36, shade(col, .85)) : '') + tube(.28, 0, .6) + (E.seen ? M.disc(E, .5, zc, .28, shade(col, 1)) + mouth(E, .22) : ''); }
    const f = M.sides(0, 0, 1, .72).front; let s = tube(.28, 0, .6) + tube(.36, .6, .72); if (!f.seen) return s;
    s += M.disc(f, .5, zc, .36, shade(col, 1.02)) + mouth(f, .22);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, u = .5 + .29 * Math.cos(a), v = zc + .29 * Math.sin(a), e = .026, c = f.at(u, v), q = [[u - e, v - e], [u + e, v - e], [u + e, v + e], [u - e, v + e]].map(t => f.at(...t)); s += M.face([q[3], q[2], c], shade(col, 1.3), false) + M.face([q[0], q[3], c], shade(col, 1.15), false) + M.face([q[0], q[1], c], shade(col, .55), false) + M.face([q[1], q[2], c], shade(col, .7), false); }
    return s; });
}
// --- toppers: a thin slab with the tile art laid on it
function modelTopper(M, p) {
  const H = .07, round = p.round, col = COLORS[topperBase(p.glyph)], outline = round ? roundOutline(0, 0, 1, 1, 0, ROUND_R, 14) : _sq(0, 0, 1, 1), blank = /^blank/.test(p.glyph), wood = p.glyph === 'planks', walk = p.glyph === 'boardRound';
  M.add([0, 0, 0, 1, 1, H], () => {
    let s = '';
    if (!M.plan) {
      s += M.skirt(outline, H, n => shade(col, M.litSoft(n) - .01));
      if (!blank) { const w = inkwell(), F = M.sides(0, 0, 1, 1);   // edge stones; board ends show where the art has planks
        const row = (f, c, n, a, b, seed) => { if (!f.seen) return; const r = rnd(seed); for (let i = 0; i < n; i++) w.add(shade(c, f.lit() * TONES[Math.floor(r() * 4)] * 1.05), _sq(a + (b - a) * i / n + .004, .006, a + (b - a) * (i + 1) / n - .004, H - .006).map(q => f.at(...q))); };
        row(F.front, wood || walk ? COLORS.planks : col, 11, 0, 1, 3);
        row(F.left, walk ? COLORS.planks : col, 9, 0, wood ? .66 : 1, 7); if (wood) row(F.left, COLORS.planks, 1, .66, 1, 2);
        if (!round) { row(F.right, col, 9, wood ? .34 : 0, 1, 5); row(F.back, col, 10, 0, 1, 9); } if (wood) row(F.right, COLORS.planks, 1, 0, .34, 2);
        s += w.svg(); }
    }
    const a = M.P(0, 0, H), b = M.P(1, 0, H), c = M.P(0, 1, H), k = v => +(v / 100).toFixed(4);
    return s + `<g transform="matrix(${k(b[0] - a[0])} ${k(b[1] - a[1])} ${k(c[0] - a[0])} ${k(c[1] - a[1])} ${_num(a[0])} ${_num(a[1])})">${glyph(p, 0, 0, 100, 0)}</g>` + `<path d="${_d(outline.map(q => M.P(q[0], q[1], H)))}" fill="none"${EDGE}/>`;
  });
}
function modelPart(M, p) {
  if (p.kind === 'riser' || p.kind === 'booster') return modelFrame(M, p);
  if (p.id === 'clip') return modelClip(M);
  if (p.id === 'pipe') return modelPipe(M);
  if (p.kind !== 'wall') return modelTopper(M, p);
  if (p.edge) return modelEdging(M, p);
  if (p.round) return modelRoundWall(M, p);
  if (p.corner) return modelCorner(M, p);
  if (p.id === 'wallStairsCF1') return modelStairsAlong(M, p);
  if (p.glyph === 'wallStairs') return modelStairWall(M, p);
  return modelWall(M, p);
}
// Largest scale (picture units per 6in) for each kind, so parts of one family keep their relative sizes.
const partScale = p => p.kind === 'wall' && !p.edge ? 74 : p.id === 'clip' ? 56 : p.id === 'pipe' ? 66 : 53;
const partTurn = p => p.kind === 'wall' && !p.edge && !p.corner ? WALL_TURN : 45;   // the angle each part's icon is drawn at
function drawPart(p, plan) {
  const turn = plan ? 0 : partTurn(p), probe = modeller(plan, 1, 0, 0, turn); modelPart(probe, p); probe.svg();   // first pass measures the part
  const b = probe.bounds, w = b[2] - b[0], h = b[3] - b[1], S = Math.min(plan ? (p.kind === 'wall' ? 88 : 92) : partScale(p), 93 / w, 93 / h);
  const M = modeller(plan, S, 50 - (b[0] + b[2]) / 2 * S, 50 - (b[1] + b[3]) / 2 * S, turn); modelPart(M, p);
  return M.svg();
}
const thumbIso = p => drawPart(p, false), thumbTop = p => drawPart(p, true);
// ---------- walls and stairs on the 3D board ----------
// On the board a wall's body ends level with the floor it stands beside (riser plus topper), as the printed walls do.
const FLOOR_Z = .46, BOARD_HIGH = FLOOR_Z / WALL_H;
// A wall, corner or stair seen from straight above, for the 2D board: the same model as the icon and the 3D board, at its measured size.
// turn = quarter turns in degrees; S = picture units per riser. Drawn around the model's own (0, 0).
const _planCache = new Map();
function boardPlan(p, turn, S) {
  const key = p.id + '|' + turn + '|' + S; let v = _planCache.get(key);
  if (v == null) { const M = modeller(true, S, 0, 0, turn); M.exact = M.board = true; modelPart(M, p); _planCache.set(key, v = M.svg()); }
  return v;
}
// How far the stairs reach out of the wall, for the 2D board's placement targets: [x0, y0, x1, y1] in the model's own units
const STAIR_REACH = { wallStair: [.24, 0, .76, .63], wallStairsCF1: [0, 0, 1, .302] };
// The part from any angle. o = {turn, tilt, top, size, standalone}: turn in degrees (icons use partTurn(p), 0 for top), tilt 5 to 80
// (icons use ISO_TILT), top = from straight above. The part keeps one size and place while it turns. Not cached.
const _sizeCache = new Map();
function partView(p, o) {
  let z = _sizeCache.get(p.id);
  if (!z) { const probe = modeller(false, 1, 0, 0); probe.exact = true; modelPart(probe, p); probe.svg(); z = probe.size; _sizeCache.set(p.id, z); }
  const mid = [0, 1, 2].map(i => (z[i] + z[i + 3]) / 2), flat = Math.hypot(z[3] - z[0], z[4] - z[1]) / 2, S = 47 / (1.2247449 * Math.hypot(flat, (z[5] - z[2]) / 2));
  const plan = !!o.top, sc = plan ? S * 1.2247449 : S, at = modeller(plan, sc, 0, 0, o.turn, o.tilt).P(...mid), M = modeller(plan, sc, 50 - at[0], 50 - at[1], o.turn, o.tilt); M.exact = true; modelPart(M, p);
  return `<svg${o.standalone ? ' xmlns="http://www.w3.org/2000/svg"' : ''} viewBox="0 0 100 100" width="${o.size || 200}" height="${o.size || 200}" role="img" aria-label="${p.name.replace(/"/g, '')}">${M.svg()}</svg>`;
}

// partThumb() is called often (every palette redraw), so finished SVG strings are cached by part, view, size.
const _thumbCache = new Map();
// Public entry point: returns a complete <svg> string. opt = {view:'iso'|'top', size:px, standalone:true for files}.
function partThumb(p, opt) {
  const o = opt || {}, view = o.view === 'top' ? 'top' : 'iso', size = o.size || 48, xmlns = o.standalone ? ' xmlns="http://www.w3.org/2000/svg"' : '';
  const key = p.id + '|' + view + '|' + size + '|' + !!o.standalone;
  let v = _thumbCache.get(key);
  if (!v) {
    v = `<svg${xmlns} viewBox="0 0 100 100" width="${size}" height="${size}" role="img" aria-label="${p.name.replace(/"/g, '')}">` + (view === 'top' ? thumbTop(p) : thumbIso(p)) + '</svg>';
    _thumbCache.set(key, v);
  }
  return v;
}
if (typeof module !== 'undefined') module.exports = { boardPlan, STAIR_REACH, COLORS, PART_COL, glyph, partThumb, topperBase, ROUND_R, roundOutline, spandrel, bandPoly, cornerArc, prismSvg, partView, partTurn, ISO_TILT };
