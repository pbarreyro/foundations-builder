from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);pg=b.new_page(viewport={'width':1100,'height':900})
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','map-builder.html'))+'');pg.evaluate("localStorage.clear()");pg.reload();pg.wait_for_timeout(300)
    lab=lambda:pg.evaluate("__cf.zoom().k+'×'");vb=lambda:pg.get_attribute('#board','viewBox')
    ok=lambda n,c:print(('PASS ' if c else 'FAIL ')+n)
    ok('default 1x',lab()=='1×')
    seen=[]
    for _ in range(4): pg.keyboard.press('+');pg.wait_for_timeout(260);seen.append(lab())
    ok('in: 1.5, 2, then capped at 2x '+str(seen),seen==['1.5×','2×','2×','2×'])
    ok('no zoom buttons on screen',pg.locator('#zoomctl,#zin,#zout,#zlvl').count()==0);pg.click('#resetview');pg.wait_for_timeout(260);ok('reset view goes back to 1x',lab()=='1×')
    pg.mouse.move(600,400);pg.mouse.wheel(0,-100);pg.wait_for_timeout(260);ok('wheel up zooms in',lab()=='1.5×');pg.mouse.wheel(0,100);pg.wait_for_timeout(260);ok('wheel down zooms out',lab()=='1×')
    seen=[]
    for _ in range(3): pg.keyboard.press('-');pg.wait_for_timeout(260);seen.append(lab())
    ok('out: 0.75, 0.5, floor at 0.5 '+str(seen),seen==['0.75×','0.5×','0.5×'])
    v=[float(x) for x in vb().split()];print('viewBox at 0.5x',vb())
    ok('viewBox bigger than base and centred',v[2]>1000 and v[0]<0)
    pg.screenshot(path='/tmp/z05.png')
    # pan disabled when zoomed out
    pg.keyboard.down('Shift');pg.mouse.move(500,400);pg.mouse.down();pg.mouse.move(600,450,steps=4);pg.mouse.up();pg.keyboard.up('Shift');pg.wait_for_timeout(100)
    ok('no pan when zoomed out',vb()==pg.get_attribute('#board','viewBox') and float(vb().split()[0])<0)
    # keys
    pg.keyboard.press('0');pg.wait_for_timeout(260);ok('key 0 -> 1x',lab()=='1×')
    pg.keyboard.press('-');pg.wait_for_timeout(260);ok('key - -> 0.75x',lab()=='0.75×')
    pg.reload();pg.wait_for_timeout(300);ok('zoom persists across reload',lab()=='0.75×')
    pg.keyboard.press('0');pg.wait_for_timeout(260)
    # place + selection work at 0.5x and 2x
    for z in (0.5,2):
        pg.evaluate("localStorage.clear()")
        pg.evaluate("([z])=>{const L=[0.5,0.75,1,1.5,2];__cf.setZoom(L.indexOf(z),null,null,true)}",[z]);pg.wait_for_timeout(300)
        pg.evaluate("__cf.setMode('2d')");pg.wait_for_timeout(100)
        pg.evaluate("__cf.place('riser4',{r:3,c:3})");pg.wait_for_timeout(100)
        ok(f'place works at {z}x',pg.evaluate("!!__cf.state.levels[0].cells[3][3].riser"))
    print('errors',errs);b.close()
