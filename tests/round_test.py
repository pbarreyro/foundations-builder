from playwright.sync_api import sync_playwright
import json
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);pg=b.new_page(viewport={'width':1100,'height':1000})
    errs=[];pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','map-builder.html'))+'');pg.wait_for_timeout(400)
    pg.evaluate("localStorage.clear()");pg.reload();pg.wait_for_timeout(300)
    def P(id,r,c,rot=0,side=None):
        t={'r':r,'c':c,'rot':rot}
        if side:t['side']=side
        pg.evaluate("([i,t])=>{__cf.place(i,t)}",[id,t])
    # layout: row1: round riser rot0..3 with round topper; row3: round riser + booster + wall; row5 booster fill on square
    for k in range(4): P('riserRound',1,1+2*k,k); P('cobbleRound' if k%2==0 else 'boardRound',1,1+2*k)
    P('riserRound',3,1,0);P('wallRound',3,1,0,'NE');P('wall01',3,1,0,'S');P('wall01',3,1,0,'W')
    P('riserRound',3,3,2);P('boosterRound',3,3)
    P('riser4',3,5);P('boosterCornerCobble',3,5,1)
    P('riser4',3,7);P('boosterCornerFlag',3,7,3)
    P('riserRound',5,5,1);P('wallRound',5,5,0,'SE');P('riserRound',5,1,3);P('wallRound',5,1,0,'NW')
    st=pg.evaluate("__cf.state.levels[0]")
    print(json.dumps({k:v for k,v in st['walls'].items()}))
    print([ (r,c,st['cells'][r][c]) for r in (1,3,5) for c in range(8) if st['cells'][r][c]['riser']][:6])
    pg.evaluate("__cf.setMode('2d')");pg.wait_for_timeout(200);pg.screenshot(path='/tmp/r2d.png',clip={'x':140,'y':270,'width':560,'height':240})
    pg.evaluate("__cf.setMode('iso')")
    for i,(y,pt) in enumerate([(35,38),(125,38),(215,38),(305,38)]):
        pg.evaluate("([y,p])=>__cf.setView(y,p)",[y,pt]);pg.wait_for_timeout(150);pg.locator('#board').screenshot(path=f'/tmp/riso{i}.png')
    print('errors',errs)
    # rotation via UI: select cell, press r
    pg.evaluate("__cf.setMode('2d')")
    b.close()
