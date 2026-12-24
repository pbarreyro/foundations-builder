from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox']);pg=b.new_page(viewport={'width':1100,'height':900});errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)));pg.on('console',lambda m:m.type=='error' and 'proxy' not in m.text and errs.append(m.text))
    pg.goto(__import__('pathlib').Path(__file__).resolve().parent.parent.joinpath('dist/map-builder.html').as_uri())
    def pl(id,**t):
        n0=pg.evaluate("JSON.stringify(window.__cf.state)");pg.evaluate("([id,t])=>window.__cf.place(id,t)",[id,t]);return pg.evaluate("JSON.stringify(window.__cf.state)")!=n0
    print(pg.evaluate("Object.keys(window.__cf)"))
    for (r,c,id) in [(2,2,'riserBoard'),(2,3,'riserBoard'),(3,2,'riser4'),(3,3,'riser4'),(5,5,'riserRound'),(5,2,'riser4'),(0,0,'riser4')]:
        print(id,pl(id,r=r,c=c,rot=1))
    res=[pl('booster2',r=3,c=2),pl('edgeStraight',r=2,c=2,side='N'),pl('edgeStraight',r=2,c=3,side='N'),pl('edgeCorner',r=3,c=3,side='SE'),pl('blankCorner',r=5,c=5),pl('edgeCorner',r=0,c=0,side='NW'),pl('cobble01',r=3,c=3),pl('booster2',r=5,c=2),pl('wall01',r=2,c=2,side='W')]
    print(res)
    pg.keyboard.press('Escape')
    pg.screenshot(path='/tmp/n_iso.png')
    pg.evaluate("window.__cf.setView && window.__cf.setView(35,38,0)")
    pg.click('#m2d')
    pg.screenshot(path='/tmp/n_2d.png')
    print(errs)
