from playwright.sync_api import sync_playwright
errs=[]
def rect(pg,s): return pg.evaluate("(s)=>{const r=document.querySelector(s).getBoundingClientRect();return {x:Math.round(r.x),y:Math.round(r.y),w:Math.round(r.width),h:Math.round(r.height)}}",s)
def ok(n,c):
    print(('PASS ' if c else 'FAIL ')+n)
    if not c: errs.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1400,'height':800})
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(__import__('pathlib').Path(__file__).resolve().parent.parent.joinpath('dist/map-builder.html').as_uri()); pg.evaluate("localStorage.clear()"); pg.reload()
    ok('toolbar is docked (static) inside the board card',pg.evaluate("getComputedStyle(document.getElementById('toolbar')).position")=='static' and pg.evaluate("document.getElementById('stage').contains(document.getElementById('toolbar'))"))
    ok('no grip or pin',pg.locator('#tbgrip,#tbpin').count()==0)
    ok('toolbar below the status line',rect(pg,'#toolbar')['y']>rect(pg,'#status')['y'])
    ok('settings icon is the last button',pg.evaluate("[...document.getElementById('toolbar').querySelectorAll('button')].pop().id")=='settingsbtn')
    pg.locator('[data-part=riser4]').dispatch_event('click'); pg.wait_for_timeout(300)
    ok('check and X appear when a part is armed',pg.locator('#editok').is_visible() and pg.locator('#editno').is_visible())
    pg.locator('#editok').click()
    pg.evaluate("__cf.place('riser4',{r:0,c:0})"); n=lambda:pg.evaluate("__cf.state.levels[0].cells.flat().filter(c=>c.riser).length")
    pg.locator('#clear').click(); ok('clear asks first',pg.inner_text('#mtitle').lower()=='are you sure?' and n()==1)
    pg.click('#modal .pane.on [data-close]'); ok('No keeps the board',n()==1)
    pg.locator('#clear').click(); pg.click('#clearyes'); ok('Yes clears it',n()==0); pg.locator('#undo').click(); ok('undo brings it back',n()==1)
    for w in (360,390,412):
        pg2=b.new_page(viewport={'width':w,'height':844},is_mobile=True,has_touch=True); pg2.goto(__import__('pathlib').Path(__file__).resolve().parent.parent.joinpath('dist/map-builder.html').as_uri()); pg2.evaluate("localStorage.clear()"); pg2.reload()
        pg2.locator('[data-part=riser4]').dispatch_event('click'); pg2.wait_for_timeout(200)
        r=rect(pg2,'#toolbar'); ok(f'phone {w}: toolbar fits one row {r}',r['x']>=0 and r['x']+r['w']<=w and r['h']<45)
    b.close()
print('ERRORS:',errs)
