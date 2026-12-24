from playwright.sync_api import sync_playwright
errs=[]
def ok(n,c):
    print(('PASS ' if c else 'FAIL ')+n)
    if not c: errs.append(n)
CNT="[...document.querySelectorAll('#board text')].filter(t=>/^([A-H]|[1-8])$/.test(t.textContent)).length"
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for w,mob in ((1100,False),(412,True)):
        pg=b.new_context(viewport={'width':w,'height':900},is_mobile=mob,has_touch=mob).new_page();pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto(__import__('pathlib').Path(__file__).resolve().parent.parent.joinpath('dist/map-builder.html').as_uri());pg.evaluate("localStorage.clear()");pg.reload()
        ok(f'{w}: iso headers shown by default (16)',pg.evaluate(CNT)==16)
        pg.locator('#m2d').dispatch_event('click');ok(f'{w}: 2D headers shown (16)',pg.evaluate(CNT)==16)
        pg.locator('#settingsbtn').click();r=[pg.locator(s).bounding_box() for s in ('#setfps','#setheads','#setlabels')]
        ok(f'{w}: three stacked toggles',r[0]['y']<r[1]['y']<r[2]['y'])
        pg.locator('#setheads').uncheck();ok(f'{w}: 2D headers hidden',pg.evaluate(CNT)==0)
        ok(f'{w}: cell labels unaffected',pg.evaluate("[...document.querySelectorAll('#board text')].filter(t=>/^[A-H][1-8]/.test(t.textContent)).length")>0)
        pg.locator('#setclose').click();pg.locator('#miso').dispatch_event('click');ok(f'{w}: iso headers hidden',pg.evaluate(CNT)==0)
        pg.reload();pg.wait_for_timeout(300);ok(f'{w}: persists',pg.evaluate(CNT)==0)
        pg.locator('#settingsbtn').click();pg.locator('#setheads').check();pg.locator('#setclose').click();ok(f'{w}: back on',pg.evaluate(CNT)==16)
        # all headers inside the viewBox at many yaws, both zoom-out and default
        bad=0
        for yaw in range(0,360,30):
            for pit in (20,35,55):
                pg.evaluate(f"window.__cf.setView({yaw},{pit})")
                bad+=pg.evaluate("""()=>{const vb=document.getElementById('board').viewBox.baseVal;let n=0;document.querySelectorAll('#board text').forEach(t=>{if(!/^([A-H]|[1-8])$/.test(t.textContent))return;const x=+t.getAttribute('x'),y=+t.getAttribute('y');if(x<0||x>640||y<0||y>580)n++});return n}""")
        ok(f'{w}: headers inside the 640x580 frame at all angles ({bad} outside)',bad==0)
        if w==1100: pg.evaluate("window.__cf.setView(45,35.264)");pg.screenshot(path='/tmp/hdr_iso.png')
    print('ERRORS',errs)
