"""Inline src/engine.js + src/thumbs.js + src/glboard.js + src/fullscreen.html into src/app.template.html -> dist/map-builder.html

The template has a marker, /*ENGINE*/, inside its first <script>. The rules engine and the part art are pasted there, so the
result is ONE self-contained HTML file that needs no server and no libraries. Run:  python3 build.py
"""
import pathlib
root = pathlib.Path(__file__).parent
code = (root / "src/engine.js").read_text() + "\n" + (root / "src/thumbs.js").read_text()
tpl = (root / "src/app.template.html").read_text()
assert tpl.count("</body>") == 1
tpl = tpl.replace("</body>", (root / "src/fullscreen.html").read_text() + "</body>")   # the full screen button
(root / "dist").mkdir(exist_ok=True)
(root / "dist/map-builder.html").write_text(tpl.replace("/*ENGINE*/", code).replace("/*GLBOARD*/", (root / "src/glboard.js").read_text()))
print("built dist/map-builder.html")
