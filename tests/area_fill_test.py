from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1300,'height':1000}); pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    def cell(r,c):
        return pg.evaluate("([r,c])=>{const e=document.querySelector(`#board .tgt[data-r='${r}'][data-c='${c}']`).getBoundingClientRect();return [e.x+e.width/2,e.y+e.height/2]}",[r,c])
    def count(k): return pg.evaluate("(k)=>__cf.state.levels[0].cells.flat().filter(c=>c[k]).length",k)
    def drag(a,b2,release=True,steps=12):
        x0,y0=cell(*a); pg.mouse.move(x0,y0); pg.mouse.down(); x1,y1=cell(*b2); pg.mouse.move(x1,y1,steps=steps)
        if release: pg.mouse.up()
    for mode in ['iso','2d']:
        pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','map-builder.html'))+''); pg.evaluate("localStorage.clear()"); pg.reload(); pg.evaluate(f"__cf.setMode('{mode}')")
        pg.evaluate("__cf.setView(45,35.264,0)")
        pg.locator('[data-part=riser4]').dispatch_event('click'); pg.wait_for_timeout(700)
        yaw0=pg.evaluate("__cf.yaw")
        # pre-fill one cell inside the block with a board riser (different part) -> must be skipped by a riser4 sweep
        pg.locator('[data-part=riserBoard]').dispatch_event('click'); pg.wait_for_timeout(300); pg.mouse.click(*cell(1,1)); 
        pg.locator('[data-part=riser4]').dispatch_event('click'); pg.wait_for_timeout(500)
        drag((0,0),(2,3),release=False)
        print(f'[{mode}] mid-drag status:',pg.inner_text('#status'),'| sweep cells:',pg.evaluate("document.querySelectorAll('#board .tgt.sweep').length"),'| skipped:',pg.evaluate("document.querySelectorAll('#board .tgt.skipped').length"))
        if mode=='iso': pg.screenshot(path='area_drag.png',clip={'x':60,'y':40,'width':1180,'height':900})
        pg.mouse.up()
        print(f'[{mode}] after release: risers',count('riser'),'(expect 12: 11 new + the board riser kept) | board riser kept:',pg.evaluate("__cf.state.levels[0].cells[1][1].riser"),'| view unchanged:',abs(pg.evaluate("__cf.yaw")-yaw0)<.01,'| toast:',pg.inner_text('#toast'))
        pg.keyboard.press('Control+z'); print(f'[{mode}] one undo reverts the whole sweep: risers',count('riser'))
        # redo sweep then topper sweep over larger block incl. empty cells (no riser) -> those blocked/skipped
        drag((0,0),(2,3)); pg.locator('[data-part=planks01]').dispatch_event('click'); pg.wait_for_timeout(400)
        drag((0,0),(3,3)); print(f'[{mode}] topper sweep over 4x4 (12 risers under it): toppers',count('cap'),'| toast:',pg.inner_text('#toast'))
        drag((0,0),(3,3)); print(f'[{mode}] same sweep again places nothing new: toppers',count('cap'),'| status:',pg.inner_text('#status')[:70])
        # plain click still places a single part; Escape mid-drag cancels
        n=count('cap'); pg.mouse.click(*cell(3,0)); print(f'[{mode}] click on a riserless cell blocked, toppers still',count('cap'))
        pg.locator('[data-part=cobble02]').dispatch_event('click'); pg.wait_for_timeout(300); pg.mouse.click(*cell(0,0)); print(f'[{mode}] single click replaces: topper A1 =',pg.evaluate("__cf.state.levels[0].cells[0][0].cap.id"))
        pg.locator('[data-part=riser4]').dispatch_event('click'); pg.wait_for_timeout(300); drag((5,5),(7,7),release=False); pg.keyboard.press('Escape'); pg.mouse.up(); print(f'[{mode}] Escape cancels sweep: risers',count('riser'),'(still 12)')
        # a drag that starts off the targets (background) still rotates the board
    # walls keep the old behaviour: drag from a ghost rotates, does not fill
    pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','map-builder.html'))+''); pg.evaluate("localStorage.clear()"); pg.reload(); pg.evaluate("__cf.setMode('iso')")
    pg.evaluate("for(let c=0;c<3;c++)__cf.place('riser4',{r:0,c})"); pg.locator('[data-part=wall01]').dispatch_event('click'); pg.wait_for_timeout(600)
    pg.mouse.move(650,880); pg.mouse.down(); pg.mouse.move(520,880,steps=8); pg.mouse.up(); print('wall armed: background drag rotates ->',round(pg.evaluate("__cf.yaw")),'(was 45), walls placed:',pg.evaluate("Object.keys(__cf.state.levels[0].walls).length"))
    pg.locator('[data-part=riser4]').dispatch_event('click'); pg.wait_for_timeout(400); pg.mouse.move(650,880); y0=pg.evaluate("__cf.yaw"); pg.mouse.down(); pg.mouse.move(540,880,steps=8); pg.mouse.up(); print('riser armed: background drag still rotates ->',round(y0),'->',round(pg.evaluate("__cf.yaw")))
    print('touch-action armed riser:',pg.evaluate("document.getElementById('board').style.touchAction"))
    b.close()
print('ERRORS',errs)
