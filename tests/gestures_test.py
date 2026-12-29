"""Touch gestures: each one the Help window lists really works, and the window shows the list that fits the device and what you are doing."""
import pathlib
from playwright.sync_api import sync_playwright
URL=pathlib.Path(__file__).resolve().parent.parent.joinpath('dist/map-builder.html').as_uri()
errs=[]
def ok(name,cond,info=''):
    print(('ok   ' if cond else 'FAIL '),name,info if not cond else '')
    if not cond:errs.append(name)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    cx=b.new_context(viewport={'width':390,'height':844},has_touch=True,is_mobile=True); pg=cx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto(URL); ev=pg.evaluate; cdp=cx.new_cdp_session(pg)
    def touch(kind,pts): cdp.send('Input.dispatchTouchEvent',{'type':'touch'+kind,'touchPoints':[{'x':x,'y':y,'id':i} for i,(x,y) in enumerate(pts)]})
    def drag(*path,wait=700):   # path: lists of finger positions
        touch('Start',path[0])
        for a,c in zip(path,path[1:]):
            for k in range(1,9): touch('Move',[(x+(u-x)*k/8,y+(v-y)*k/8) for (x,y),(u,v) in zip(a,c)]); pg.wait_for_timeout(12)
        touch('End',[]); pg.wait_for_timeout(wait)
    pick=lambda i:pg.locator(f'[data-part={i}]').dispatch_event('click')
    C="([r,c])=>{const e=document.querySelector(`#board .tgt[data-r='${r}'][data-c='${c}']`).getBoundingClientRect();return [e.x+e.width/2,e.y+e.height/2]}"
    at=lambda r,c:tuple(ev(C,[r,c])); risers=lambda:ev("__cf.state.levels[0].cells.flat().filter(c=>c.riser).length"); zoom=lambda:ev("__cf.zoom()"); cam=lambda:(ev("__cf.yaw"),ev("__cf.pitch"))
    ev("document.getElementById('stage').scrollIntoView()"); pg.click('#m2d'); pg.wait_for_timeout(200)
    # placing
    pick('riser4'); pg.wait_for_timeout(900); pg.touchscreen.tap(*at(1,1)); ok('tap places a part',risers()==1); pg.wait_for_timeout(400)
    drag([at(3,1)],[at(3,4)]); ok('drag fills a block',risers()==5,risers()); pg.locator('#editok').tap()
    # selecting
    pg.wait_for_timeout(300); pg.touchscreen.tap(*at(3,2)); n=lambda:pg.inner_text('#selbar b') if pg.is_visible('#selbar') else ''; ok('tap selects a tile',n()=='1 tile selected',n()); pg.wait_for_timeout(400)
    ev("document.querySelector('#selbar [data-bulk=clear]').click()"); pg.locator('#selmode').tap(); drag([at(3,1)],[at(3,4)]); ok('drag selects a block',n()=='4 tiles selected',n()); pg.locator('#selmode').tap(); ev("document.querySelector('#selbar [data-bulk=clear]').click()")
    # view
    pg.click('#miso'); pg.wait_for_timeout(300); x,y=ev("(()=>{const r=document.getElementById('board').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()")
    front="(()=>{const e=[...document.querySelectorAll('#board .tgt')].map(e=>e.getBoundingClientRect());return [Math.min(...e.map(r=>r.top)),Math.max(...e.map(r=>r.bottom))]})()"
    a=at(7,7); f=cam(); drag([(x-60,y)],[(x-15,y)],wait=0); m=cam(); c=at(7,7); ok('drag sideways turns the board',abs(m[0]-f[0])>5,(f,m)); ok('the front follows the finger, as in the picture',c[0]>a[0]+5,(a,c)); pg.wait_for_timeout(700)
    ev("__cf.reset()"); pg.wait_for_timeout(700); f=cam(); s=ev("scrollY"); h=ev(front); drag([(x-40,y-30)],[(x-10,y-30)],[(x-10,y+40)]); m=cam(); h2=ev(front); ok('then down tilts it, seen from higher up',m[1]>f[1]+3 and h2[1]-h2[0]>h[1]-h[0] and ev("scrollY")==s,(f,m,h,h2,ev("scrollY"),s))
    ev("__cf.reset()"); pg.wait_for_timeout(700); drag([(x-20,y),(x+20,y)],[(x-60,y),(x+60,y)]); z=zoom(); ok('pinch apart zooms in',z['k']>1,z)
    drag([(x-30,y),(x+10,y)],[(x+20,y),(x+60,y)]); z2=zoom(); ok('two fingers move the zoomed board',z2['k']==z['k'] and z2['x']!=z['x'],(z,z2))
    r=ev("(()=>{const r=document.getElementById('board').getBoundingClientRect();return [r.x+12,r.bottom-12]})()"); ev("__cf.setZoom(1)"); pg.wait_for_timeout(700)
    pg.touchscreen.tap(*r); pg.wait_for_timeout(60); pg.touchscreen.tap(*r); pg.wait_for_timeout(900); ok('double-tap beside the grid resets the view',zoom()['k']==1,zoom())
    # the window: touch first on a phone, the group in use first
    def help_(q,tap=True):
        (q.tap if tap else q.click)('#mb-help'); l=q.inner_text('[data-cmd=keys]'); (q.tap if tap else q.click)('[data-cmd=keys]')
        return l,q.evaluate("document.getElementById('mtitle').textContent"),q.evaluate("[...document.querySelectorAll('#keylist section')].map(s=>s.dataset.group)"),q.evaluate("[...document.querySelectorAll('#keylist h3 i')].map(i=>i.closest('section').dataset.group)")
    g=help_(pg); ok('touch opens the gestures',g==('Touch gestures','Touch gestures',['place','select','view'],[]),g); ok('nine animated pictures',pg.locator('#keylist svg.gs').count()==9 and ev("[...document.querySelectorAll('#keylist svg.gs')].every(s=>s.getAnimations({subtree:true}).length)"))
    ok('fits the phone',ev("document.documentElement.scrollWidth<=innerWidth&&document.querySelector('.dbody').scrollWidth<=document.querySelector('.dbody').clientWidth")); pg.screenshot(path='gestures_phone.png')
    pg.tap('#keytab-keys'); ok('the other tab has the keyboard',pg.inner_text('#mtitle').lower()=='keyboard shortcuts' and pg.locator('#keylist table').count()==4); pg.tap('#modal .dclose')
    pick('riser4'); g=help_(pg); ok('while placing, that group is first',g[2][0]=='place' and g[3]==['place'],g); pg.tap('#modal .dclose'); pg.locator('#editok').tap()
    ev("__cf.setZoom(3)"); g=help_(pg); ok('while zoomed, the view group is first',g[2][0]=='view' and g[3]==['view'],g); pg.tap('#modal .dclose'); cx.close()
    d=b.new_page(viewport={'width':1200,'height':900}); d.on('pageerror',lambda e:errs.append(str(e))); d.goto(URL); g=help_(d,False); ok('a mouse opens the shortcuts',g==('Keyboard shortcuts','Keyboard shortcuts',['place','select','view','any'],[]),g)
    d.focus('#keytab-keys'); d.keyboard.press('ArrowLeft'); ok('arrow keys switch tabs',d.evaluate("document.activeElement.id")=='keytab-touch' and d.locator('#keylist svg.gs').count()==9); d.screenshot(path='gestures_desktop.png'); d.keyboard.press('Escape')
    d.evaluate("__cf.place('riser4',{r:0,c:0})"); g=help_(d,False); ok('with a tile selected, that group is first',g[2][0]=='select' and g[3]==['select'],g); d.screenshot(path='gestures_keys.png')
    m=b.new_context(reduced_motion='reduce').new_page(); m.goto(URL); m.click('#mb-help'); m.click('[data-cmd=keys]'); m.click('#keytab-touch'); ok('no motion when the device asks for less',m.evaluate("document.getAnimations().filter(a=>a.effect.target.closest('.gs')).length")==0); m.screenshot(path='gestures_still.png')
    b.close()
print('ERRORS:',errs)
raise SystemExit(1 if errs else 0)
