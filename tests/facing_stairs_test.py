# Two 6in Stair Walls cannot face each other across one tile: the target stays visible in red and says why, in 2D and 3D.
import pathlib
from playwright.sync_api import sync_playwright
PAGE = (pathlib.Path(__file__).resolve().parent.parent / 'dist' / 'map-builder.html').as_uri()
WALLS = "Object.keys(__cf.state.levels[0].walls).length"
with sync_playwright() as p:
    b = p.chromium.launch(); errs = []
    g = b.new_page(viewport={'width': 1300, 'height': 1000}); g.on('pageerror', lambda e: errs.append(str(e))); g.goto(PAGE)
    g.evaluate("for(const r of [2,4])for(const c of [3,4])__cf.place('riser4',{r,c});__cf.place('wallStair',{r:2,c:3,side:'S'})")
    for mode in ('m2d', 'miso'):
        g.evaluate(f"document.getElementById('{mode}').click();__cf.arm(null);__cf.arm('wallStair')"); g.wait_for_timeout(250)
        cls = lambda c, s: g.evaluate("([c,s])=>document.querySelector(`.etgt[data-r='4'][data-c='${c}'][data-side='${s}']`)?.getAttribute('class')", [c, s])
        got = [cls(3, 'N'), cls(3, 'Nba'), cls(4, 'N')]; print(mode, got)
        assert got == ['etgt invalid', 'etgt valid', 'etgt valid'], got
        q = g.evaluate("""()=>{const e=document.querySelector(".etgt[data-r='4'][data-c='3'][data-side='N']"),k=[...e.children].filter(x=>!x.classList.contains('span')).pop(),b=k.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]}""")
        g.mouse.move(*q); g.wait_for_timeout(150); txt = g.evaluate("document.body.innerText")
        assert 'Blocked: Its stairs would run into the stairs of the 6″ Stair Wall on C4 (S)' in txt, [l for l in txt.split('\n') if 'locked' in l]
        g.screenshot(path=f'/tmp/facing_{mode}.png'); n = g.evaluate(WALLS); g.mouse.click(*q); g.wait_for_timeout(150); assert g.evaluate(WALLS) == n
        print(mode, 'red target, reason shown, nothing placed: OK')
    assert not errs, errs
    b.close()
