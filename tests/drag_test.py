from playwright.sync_api import sync_playwright
errs=[]
def box(pg,sel):
    return pg.evaluate("(s)=>{const r=document.querySelector(s).getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height}}",sel)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])  # add executable_path='/path/to/chrome' if needed
    pg=b.new_page(viewport={'width':1400,'height':900})
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','map-builder.html'))); pg.evaluate("localStorage.clear()"); pg.reload()
    bd=box(pg,'#board'); cx,cy=bd['x']+bd['w']/2,bd['y']+bd['h']/2
    print('defaults: yaw',pg.evaluate('__cf.yaw'),'pitch',round(pg.evaluate('__cf.pitch'),2))
    # --- iso drag on empty board area (no part armed)
    pg.mouse.move(cx,cy); pg.mouse.down(); pg.mouse.move(cx+60,cy,steps=6); pg.mouse.move(cx+100,cy+40,steps=6)
    mid=(round(pg.evaluate('__cf.yaw'),1),round(pg.evaluate('__cf.pitch'),1)); pg.mouse.up(); pg.wait_for_timeout(300)
    print('iso drag right+down mid-drag (yaw,pitch):',mid,' after release:',round(pg.evaluate('__cf.yaw'),1),round(pg.evaluate('__cf.pitch'),1))
    # --- drag that STARTS on a target while a riser is armed fills the swept block (it no longer rotates); a wall armed keeps the old behaviour
    pg.evaluate("__cf.reset()"); pg.wait_for_timeout(300)
    pg.click('[data-part="riser4"]'); pg.wait_for_timeout(700)
    t=box(pg,'#board .tgt[data-r="1"][data-c="1"]'); tx,ty=t['x']+t['w']/2,t['y']+t['h']/2
    pg.mouse.move(tx,ty); pg.mouse.down(); pg.mouse.move(tx+80,ty,steps=8); pg.mouse.up(); pg.wait_for_timeout(300)
    n=pg.evaluate("__cf.state.levels[0].cells.flat().filter(c=>c.riser).length")
    print('drag starting on a target while armed -> risers placed:',n,'(fill, expect >1), yaw now',round(pg.evaluate('__cf.yaw'),1),'(expect 45)')
    assert n>1 and abs(pg.evaluate('__cf.yaw')-45)<.01
    # --- plain click still places
    pg.evaluate("__cf.reset()"); pg.wait_for_timeout(300)
    t=box(pg,'#board .tgt[data-r="1"][data-c="1"]'); pg.mouse.click(t['x']+t['w']/2,t['y']+t['h']/2)
    print('plain click places:',pg.evaluate("__cf.state.levels[0].cells.flat().filter(c=>c.riser).length"),'(expect 1)')
    # --- magnetic snap: small drag settles back to a standard view
    pg.mouse.move(cx,cy+200); pg.mouse.down(); pg.mouse.move(cx+10,cy+200,steps=4); pg.mouse.up(); pg.wait_for_timeout(300)
    print('10px drag snaps back to yaw',round(pg.evaluate('__cf.yaw'),2))
    # --- 2D mode: grab-and-turn
    pg.click('#editok'); pg.evaluate("__cf.setMode('2d')")
    bd=box(pg,'#board'); cx,cy=bd['x']+bd['w']/2,bd['y']+bd['h']/2
    pg.mouse.move(cx+150,cy); pg.mouse.down(); pg.mouse.move(cx+106,cy+106,steps=10); pg.mouse.move(cx,cy+150,steps=10)
    mid=round(pg.evaluate('__cf.flat'),1); pg.mouse.up(); pg.wait_for_timeout(300)
    print('2D drag a quarter turn: mid-drag',mid,' after snap',round(pg.evaluate('__cf.flat'),1))
    pg.click('#vright'); pg.wait_for_timeout(300); print('2D clockwise button ->',round(pg.evaluate('__cf.flat'),1))
    pg.click('#resetview'); pg.wait_for_timeout(300); print('2D reset ->',round(pg.evaluate('__cf.flat'),1))
    # persistence
    pg.evaluate("__cf.setMode('iso')"); pg.mouse.move(cx,cy); pg.mouse.down(); pg.mouse.move(cx+50,cy+30,steps=5); pg.mouse.up(); pg.wait_for_timeout(300)
    y0=round(pg.evaluate('__cf.yaw'),1); pg.reload(); print('yaw persisted:',y0,'->',round(pg.evaluate('__cf.yaw'),1))
    b.close()
print('ERRORS:',errs)
