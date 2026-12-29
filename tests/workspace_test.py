"""The one-screen workspace: nothing scrolls the page, the parts list beside or under the board, and messages that can be seen."""
import pathlib,sys
from playwright.sync_api import sync_playwright
URL=(pathlib.Path(__file__).resolve().parent.parent/'dist/map-builder.html').as_uri()
errs=[]
def ok(name,cond,info=''):
    print(('ok   ' if cond else 'FAIL '),name,'' if cond else info)
    if not cond: errs.append(name)
R="s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.top,r.right,r.bottom]}"
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for w,h,touch in ((1440,900,0),(1024,700,0),(820,1180,1),(412,780,1),(390,650,1),(360,600,1),(800,360,1)):
        cx=b.new_context(viewport={'width':w,'height':h},has_touch=bool(touch),is_mobile=bool(touch));pg=cx.new_page();pg.on('pageerror',lambda e:errs.append(str(e)));pg.goto(URL)
        tag=f'{w}x{h}: ';rect=lambda s:pg.evaluate(R,s);dock=h>w or w<700
        ok(tag+'page never scrolls',pg.evaluate("document.documentElement.scrollHeight<=innerHeight&&document.documentElement.scrollWidth<=innerWidth"))
        ok(tag+'thin menu bar',rect('header')[3]<=36 and pg.locator('header #fsb').count()==0,rect('header'));ok(tag+'full screen button is in the toolbar and fits',pg.locator('#toolbar #fsb').count()==1 and pg.evaluate("(()=>{const r=[...document.querySelectorAll('#toolbar button')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect());return r.every(x=>x.width>=34&&x.left>=0&&x.right<=innerWidth)&&r.every((x,i)=>!i||x.left>=r[i-1].right-1)})()"))
        s,q=rect('#stage'),rect('#palette-card');ok(tag+'board and parts are both on screen',all(x[0]>=0 and x[1]>=0 and x[2]<=w and x[3]<=h for x in (s,q)) and (q[1]>=s[3] if dock else q[2]<=s[0]),(s,q))
        ok(tag+'top row fits and nothing overlaps',pg.evaluate("(()=>{const r=['#floorw','.seg'].map(s=>document.querySelector(s).getBoundingClientRect());return r[0].right<=r[1].left&&r[1].right<=document.querySelector('#stage').getBoundingClientRect().right})()"))
        # the group buttons
        for g in ('Walls','Other','Risers'):
            pg.click(f'#pcats [data-cat={g}]');pg.wait_for_timeout(700)
            v=pg.evaluate("g=>{const p=document.querySelector('#palette').getBoundingClientRect(),e=[...document.querySelectorAll('#palette .grp')].find(x=>x.textContent===g).nextElementSibling.getBoundingClientRect();return [e.left>=p.left-1&&e.top>=p.top-1&&e.right<=p.right+1&&e.bottom<=p.bottom+1,document.querySelector('#pcats [aria-current=true]').textContent]}",g)
            ok(tag+g+' button shows that group',v==[True,g],v)
        # pick a part without the board moving
        bd=rect('#board')
        if dock:
            pg.click('#ptoggle');pg.wait_for_timeout(100);a=rect('#palette-card')
            ok(tag+'All opens the full list',a[3]-a[1]>(q[3]-q[1])*2 and a[3]<=h+1,a);ok(tag+'the board keeps its place',all(abs(x-y)<1 for x,y in zip(rect('#board'),bd)),(rect('#board'),bd))
            pg.fill('#search','4 way');pg.click('[data-part=riser4]');ok(tag+'picking closes the list, clears the search',not pg.is_visible('#search') and pg.locator('#palette .part').count()==59)
            r=rect('[data-part=riser4]');ok(tag+'the picked part is in view',r[0]>=0 and r[2]<=w)
        else:
            pg.click('[data-part=riser4]')
        ok(tag+'the hint names the part',pg.inner_text('#hint').startswith('Placing 4 Way Riser'))
        t=pg.evaluate("[...document.querySelectorAll('#toolbar button')].filter(b=>b.offsetParent).map(b=>b.getBoundingClientRect()).map(r=>[r.width,r.left,r.right])");ok(tag+'toolbar buttons are big enough while placing',all(x[0]>=34 and x[1]>=0 and x[2]<=w for x in t),t)
        pg.locator('#board .tgt[data-r="3"][data-c="3"]').click();pg.wait_for_timeout(50)
        ok(tag+'placed, counted, still picked',pg.inner_text('[data-part=riser4] .cnt')=='1' and pg.locator('.part.armed').count()==1)
        pg.click('#editok');pg.wait_for_timeout(300)
        ok(tag+'the message is on top and below the bar',pg.evaluate("(()=>{const t=document.getElementById('toast');t.style.pointerEvents='auto';const r=t.getBoundingClientRect(),e=document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2);t.style.pointerEvents='';return e===t&&r.top>=document.querySelector('header').offsetHeight})()"))
        # selection bar and windows stay on screen
        pg.locator('#board .tgt[data-r="3"][data-c="3"]').click();r=rect('#selbar');ok(tag+'selection bar fits',r[0]>=0 and r[2]<=w and r[3]<=rect('#toolbar')[1]+2,r)
        a,e=rect('#board'),rect('header');ok(tag+'the map runs edge to edge under the bar',a[0]==(0 if dock else q[2]) and a[2]==w and abs(a[1]-e[3])<1 and abs(a[3]-(q[1] if dock else h))<1,(a,e,q))
        for m,c in (('view','print'),('view','inventory'),('help','rules')):
            pg.click('#mb-'+m);pg.click(f'[data-cmd={c}]');r=rect('#modal .dlg');ok(tag+c+' window fits',r[0]>=0 and r[1]>=0 and r[2]<=w and r[3]<=h,r);pg.keyboard.press('Escape')
        if not dock:   # hide and show the side list; remembered
            pg.keyboard.press('Escape');pg.click('#ptoggle');ok(tag+'list hides, board widens',not pg.is_visible('#palette-card') and rect('#board')[2]-rect('#board')[0]>bd[2]-bd[0]+100)
            pg.reload();ok(tag+'stays hidden after reload',not pg.is_visible('#palette-card'));pg.click('#popen');ok(tag+'Parts brings it back',pg.is_visible('#search'))
            pg.keyboard.press('p');ok(tag+'P hides it',not pg.is_visible('#palette-card'));pg.keyboard.press('/');ok(tag+'/ opens the search',pg.evaluate("document.activeElement.id")=='search')
        cx.close()
    # a finger dragged up or down tilts the board (the page used to scroll instead)
    cx=b.new_context(viewport={'width':390,'height':780},has_touch=True,is_mobile=True);pg=cx.new_page();pg.goto(URL);c=cx.new_cdp_session(pg);p0=pg.evaluate('__cf.pitch');x,y=195,300
    c.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
    for i in range(1,9): c.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x,'y':y+i*8}]})
    c.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});pg.wait_for_timeout(400);ok('touch: dragging down tilts',pg.evaluate('__cf.pitch')>p0+8,pg.evaluate('__cf.pitch'))
    # pinch: two fingers apart zoom in, together zoom out
    k=lambda:pg.evaluate('__cf.zoom().k')
    def pinch(a,b):
        pts=lambda d:[{'x':195-d,'y':300,'id':1},{'x':195+d,'y':300,'id':2}]
        c.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':pts(a)})
        for i in range(1,7): c.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':pts(a+(b-a)*i/6)});pg.wait_for_timeout(20)
        c.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});pg.wait_for_timeout(300)
    pinch(40,65);z=k();ok('touch: pinch out zooms in',z>1,z);pinch(65,40);ok('touch: pinch in zooms out',k()<z,k())
    # zooming at a point keeps that point still, also in a window much wider than the board
    pg=b.new_page(viewport={'width':1500,'height':700});pg.goto(URL);at="(()=>{const m=document.getElementById('board').getScreenCTM();return [(900-m.e)/m.a,(300-m.f)/m.d]})()"
    a=pg.evaluate(at);pg.evaluate('__cf.setZoom(4,900,300,true)');d=pg.evaluate(at);ok('zoom keeps the point under the pointer',abs(a[0]-d[0])<1 and abs(a[1]-d[1])<1,(a,d))
    b.close()
print('ERRORS:',errs);sys.exit(bool(errs))
