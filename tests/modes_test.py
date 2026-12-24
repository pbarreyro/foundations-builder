"""Drives the UI in both display modes: place risers/toppers/walls, check rule feedback and the cascade."""
import os
from playwright.sync_api import sync_playwright
PAGE='file://'+os.path.abspath(os.path.join(os.path.dirname(__file__),'..','dist','map-builder.html'))
errs=[]
def ghost_xy(pg,i):
    return pg.evaluate("(i)=>{const g=document.querySelectorAll('#board .etgt.valid')[i];const r=g.querySelector('polygon:last-child, rect').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}",i)
def flow(pg,mode):
    pg.evaluate(f"__cf.setMode('{mode}')")
    pg.click('[data-part="riser4"]')
    for r in range(3):
        for c in range(3): pg.locator(f'#board .tgt[data-r="{r}"][data-c="{c}"]').click()
    pg.click('[data-part="riserBoard"]'); pg.locator('#board .tgt[data-r="1"][data-c="1"]').click()
    pg.click('[data-part="streetT"]')
    for r in range(3):
        for c in range(3): pg.locator(f'#board .tgt[data-r="{r}"][data-c="{c}"]').click()
    pg.click('#editok')   # green check: keep the changes and stop placing (Esc would ask whether to undo them)
    pg.click('[data-part="wall04"]')
    pg.wait_for_timeout(900)   # the page scrolls the board back into view when a part is picked
    x,y=ghost_xy(pg,2); pg.mouse.move(x,y); st=pg.inner_text('#status'); pg.mouse.click(x,y)
    walls=pg.evaluate("Object.keys(__cf.state.levels[0].walls).length")
    assert walls==1 and st.startswith('Allowed'), (mode,walls,st)
    pg.click('#editok')   # green check: keep the changes and stop placing (Esc would ask whether to undo them)
    pg.click('[data-part="riserBoard"]'); pg.wait_for_timeout(900)
    pg.locator('#board .tgt[data-r="0"][data-c="1"]').click()
    assert 'lost its support' in pg.inner_text('#toast'), mode
    print(f'[{mode}] OK: wall placed, board-riser swap cascaded, status="{st}"')
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])  # add executable_path='/path/to/chrome' if Playwright's own browser isn't installed
    for mode in ('iso','2d'):
        pg=b.new_page(viewport={'width':1400,'height':900})
        pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
        pg.goto(PAGE); pg.evaluate("localStorage.clear()"); pg.reload()
        flow(pg,mode)
    b.close()
assert not errs, errs
print('ALL OK, no console errors')
