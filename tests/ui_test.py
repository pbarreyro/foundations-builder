import sys, json
from playwright.sync_api import sync_playwright
errs=[]
TOP_JS = "(i)=>{const g=document.querySelectorAll('#board .etgt.valid')[i];const r=g.querySelector('polygon:last-child').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]}"
def ghost_click(pg,i):
    x,y=pg.evaluate(TOP_JS,i); pg.mouse.click(x,y)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])  # add executable_path='/path/to/chrome' if needed
    pg=b.new_page(viewport={'width':1400,'height':900})
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','map-builder.html')))
    pg.screenshot(path='shot0.png')
    # arm topper with no riser: all targets should be invalid
    pg.click('[data-part="cobble01"]')
    inv=pg.locator('#board .tgt.invalid').count(); val=pg.locator('#board .tgt.valid').count()
    print('topper armed, empty board -> valid',val,'invalid',inv)
    # place risers on all 9 via UI
    pg.click('[data-part="riser4"]')
    for r in range(3):
        for c in range(3):
            pg.locator(f'#board .tgt[data-r="{r}"][data-c="{c}"]').click()
    print('after risers:',pg.evaluate("document.getElementById('floorw').innerText.replace(/\\n/g,' | ')"))
    # walls: armed wall -> only perimeter valid edges shown
    pg.click('[data-part="wall01"]')
    print('wall targets valid',pg.locator('#board .etgt.valid').count(),'invalid',pg.locator('#board .etgt.invalid').count())
    ghost_click(pg,0)
    pg.click('[data-part="wall06"]')
    ghost_click(pg,3)
    # toppers on all cells, rotate some street pieces
    pg.click('[data-part="cobble02"]')
    for r in range(3):
        for c in range(3):
            if (r,c)==(1,1): continue
            pg.locator(f'#board .tgt[data-r="{r}"][data-c="{c}"]').click()
    pg.click('[data-part="streetX"]')
    pg.locator('#board .tgt[data-r="1"][data-c="1"]').click()
    pg.click('#editok')
    print('floor:',pg.evaluate("document.getElementById('floorw').innerText.replace(/\\n/g,' | ')"))
    pg.locator('#board .tgt[data-r="0"][data-c="0"]').click()
    pg.screenshot(path='shot1.png',full_page=True)
    # swap a riser to board-level under a wall -> cascade toast
    pg.click('[data-part="riserBoard"]')
    pg.locator('#board .tgt[data-r="0"][data-c="0"]').click()
    print('toast:',pg.inner_text('#toast'))
    # board riser: wall rejected
    pg.click('[data-part="wall02"]')
    print('wall on board riser valid targets in cell A1:',pg.locator('#board .etgt.valid[data-r="0"][data-c="0"]').count())
    pg.click('#editok')
    pg.click('#mb-view'); pg.click('[data-cmd=print]')   # the print list now lives in a panel over the board
    print('BOM:',pg.evaluate("document.getElementById('bom').innerText.replace(/\\n/g,' ').replace(/\\t/g,' ')")[:400])
    pg.fill('#own-riser4','3')
    print('print riser4 after own=3:',pg.evaluate("[...document.querySelectorAll('#bom tr')].find(r=>r.innerText.includes('4 Way')).innerText.replace(/\\s+/g,' ')"))
    # reload persistence
    pg.reload(); print('persisted risers:',pg.evaluate("__cf.state.levels[0].cells[1][1].riser"))
    pg.screenshot(path='shot2.png',full_page=True)
    b.close()
print('ERRORS:',errs)
