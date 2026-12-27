#!/usr/bin/env python3
"""Build docs/icon-brand-sheet.html: inlines src/engine.js + src/thumbs.js into tools/brand.template.html (marker /*SRC*/)."""
from pathlib import Path
r=Path(__file__).resolve().parent.parent
t=(r/'tools/brand.template.html').read_text().replace('/*SRC*/',(r/'src/engine.js').read_text()+'\n'+(r/'src/thumbs.js').read_text())
assert t.count('</body>')==1
t=t.replace('</body>',(r/'src/fullscreen.html').read_text()+'</body>')   # the full screen button
(r/'docs/icon-brand-sheet.html').write_text(t);print('built docs/icon-brand-sheet.html')
