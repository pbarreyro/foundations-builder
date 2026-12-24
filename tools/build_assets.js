// Writes every part thumbnail to assets/thumbs/: SVG (iso + top), PNG (if rsvg-convert exists), sprite.svg, manifest.json, sheet.html
// usage: node tools/build_assets.js [outDir]
const fs = require('fs'), path = require('path'), cp = require('child_process');
const root = path.join(__dirname, '..');
const E = require(path.join(root, 'src/engine.js')), T = require(path.join(root, 'src/thumbs.js'));
const out = path.resolve(process.argv[2] || path.join(root, 'assets/thumbs'));
// PNGs need the rsvg-convert tool; without it only SVGs are written.
const png = cp.spawnSync('rsvg-convert', ['--version']).status === 0;
const views = ['iso', 'top'], manifest = [], symbols = [];
views.forEach(v => fs.mkdirSync(path.join(out, v), { recursive: true }));
if (png) views.forEach(v => fs.mkdirSync(path.join(out, 'png', v), { recursive: true }));
// One iso and one top-down SVG (and PNG) per catalog part, collected into a sprite sheet and a manifest the UI or other tools can read.
for (const p of Object.values(E.CATALOG)) {
  const files = {};
  for (const v of views) {
    const svg = T.partThumb(p, { view: v, size: 128, standalone: true });
    fs.writeFileSync(path.join(out, v, p.id + '.svg'), svg + '\n');
    files[v] = `${v}/${p.id}.svg`;
    if (png) { cp.spawnSync('rsvg-convert', ['-w', '256', '-h', '256', '-o', path.join(out, 'png', v, p.id + '.png')], { input: svg }); files[v + 'Png'] = `png/${v}/${p.id}.png`; }
    if (v === 'iso') symbols.push(`<symbol id="cf-${p.id}" viewBox="0 0 100 100">${svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '')}</symbol>`);
  }
  manifest.push({ id: p.id, name: p.name, kind: p.kind, sources: p.src, files });
}
// sprite.svg: every iso thumbnail as a <symbol id="cf-<partId>">; manifest.json: id, name, kind, kit and file names per part.
fs.writeFileSync(path.join(out, 'sprite.svg'), `<svg xmlns="http://www.w3.org/2000/svg" style="display:none">${symbols.join('')}</svg>\n`);
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
// sheet.html: a contact sheet of every thumbnail for quick review.
const cell = (m, v) => `<figure><img src="${m.files[v]}" width="96" height="96" alt=""><figcaption>${m.name}<small>${m.id}</small></figcaption></figure>`;
fs.writeFileSync(path.join(out, 'sheet.html'), `<!doctype html><meta charset="utf-8"><title>Part thumbnails</title><style>body{font:13px system-ui;margin:20px;background:#fffdf8;color:#26231e}h2{margin:22px 0 6px;font-size:14px}.g{display:flex;flex-wrap:wrap;gap:10px}figure{margin:0;width:112px;text-align:center}figcaption{font-size:11px;line-height:1.2}small{display:block;color:#7a7367}</style>` +
  ['riser', 'booster', 'topper', 'wall', 'accessory'].map(k => `<h2>${k}</h2><div class="g">${manifest.filter(m => m.kind === k).map(m => cell(m, 'iso') + cell(m, 'top')).join('')}</div>`).join(''));
console.log(manifest.length + ' parts x ' + views.length + ' views -> ' + out + (png ? ' (with PNG)' : ' (SVG only, no rsvg-convert)'));
