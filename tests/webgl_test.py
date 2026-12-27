"""WebGL board: real mouse use, agreement with the SVG board's click targets, fallback, zoom, theme. Needs no graphics card (?gl=1). Exits non-zero on a failure."""
import os, sys, json
from playwright.sync_api import sync_playwright
ARGS=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
PAGE='file://'+os.path.abspath(os.path.join(os.path.dirname(__file__),'..','dist','map-builder.html'))
errs=[];bad=0
def ok(name,cond,info=''):
    global bad
    if not cond: bad+=1
    print('ok  ' if cond else 'FAIL',name,'' if cond else info)
XY="""([r,c,dx,dy,z])=>{const i=__cf.camInfo(),m=document.getElementById('board').getScreenCTM(),x=c+dx-i.GRID/2,y=r+dy-i.GRID/2,a=x*i.cs-y*i.sn,b=x*i.sn+y*i.cs,X=i.OX+a*i.KS*i.U,Y=i.OY+b*i.KS*i.U*i.sp-z*i.KS*i.U*i.cp;return [m.a*X+m.e,m.d*Y+m.f]}"""
with sync_playwright() as p:
    b=p.chromium.launch(args=ARGS);g=b.new_page(viewport={'width':1200,'height':1000})
    g.on('pageerror',lambda e:errs.append(str(e)));g.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    g.goto(PAGE+'?gl=1');g.wait_for_timeout(300)
    at=lambda r,c,dx=.5,dy=.5,z=0:g.evaluate(XY,[r,c,dx,dy,z])
    cell=lambda r,c:g.evaluate(f"__cf.state.levels[0].cells[{r}][{c}]");walls=lambda:g.evaluate("__cf.state.levels[0].walls")
    px=lambda x,y:None
    ok('WebGL is on and the board holds only compass and caption',g.evaluate("__cf.gl.on&&!document.querySelector('#board .tgt')&&!!document.querySelector('#hud')"),g.evaluate("__cf.gl.error"))
    arm=lambda i:(g.locator(f'[data-part="{i}"]').first.click(),g.wait_for_timeout(500))
    done=lambda:(g.locator('#editok').click(),g.wait_for_timeout(50))
    arm('riser4');x,y=at(2,2);g.mouse.move(x,y);ok('hover shows the rule result','Allowed' in g.inner_text('#status'),g.inner_text('#status'))
    ok('pointer cursor over a target',g.evaluate("document.getElementById('board').style.cursor")=='pointer')
    g.mouse.click(x,y);ok('click places a riser',cell(2,2)['riser']=='riser4')
    a=at(4,2);e=at(5,4);g.mouse.move(*a);g.mouse.down();g.mouse.move(*at(4,3),steps=3);g.mouse.move(*e,steps=5);ok('sweep says how many','6' in g.inner_text('#status'),g.inner_text('#status'));g.mouse.up()
    ok('sweep fills 2 x 3',all(cell(r,c)['riser']=='riser4' for r in (4,5) for c in (2,3,4)))
    g.evaluate("document.getElementById('undo').click()");ok('one undo takes the sweep back',cell(4,2)['riser'] is None and cell(2,2)['riser']=='riser4')
    done()
    g.evaluate("['riser4','riser4'].forEach((id,i)=>__cf.place(id,{r:2,c:3+i}));__cf.place('riserRound',{r:3,c:2,rot:0})")
    arm('wall01');x,y=at(2,4,1.06,.5,.3);g.mouse.move(x,y);ok('hover on a wall target',"Allowed" in g.inner_text('#status'),g.inner_text('#status'))
    g.mouse.click(x,y);ok('click places a wall','2,4,E' in walls(),walls())
    x,y=at(2,3,1,1.06,.3);g.mouse.click(x,y);ok('click on the joint places a wall across it','2,3,Sba' in walls(),walls())
    n=len(walls());x,y=at(6,6);g.mouse.click(x,y);ok('click on bare ground with a wall armed does nothing',len(walls())==n)
    done();g.wait_for_timeout(100)
    g.mouse.click(*at(2,2,z=.42));ok('click selects a tile',g.locator('#selbar').is_visible() and '1' in g.inner_text('#selbar'))
    g.keyboard.down('Shift');g.mouse.click(*at(2,3,z=.42));g.keyboard.up('Shift');ok('Shift-click adds a tile','2' in g.inner_text('#selbar'),g.inner_text('#selbar'))
    g.keyboard.press('Escape');g.locator('#selmode').click();g.mouse.move(*at(2,2,z=.42));g.mouse.down();g.mouse.move(*at(2,3,z=.42),steps=4);g.mouse.move(*at(2,4,z=.42),steps=4);g.mouse.up()
    ok('select mode sweeps three tiles','3' in g.inner_text('#selbar'),g.inner_text('#selbar'));g.locator('#selmode').click();g.keyboard.press('Escape')
    y0=g.evaluate("__cf.yaw");s=json.dumps(g.evaluate("__cf.state"));n0=g.evaluate("__cf.gl.stats.builds")
    m=at(6,3);g.mouse.move(*m);g.mouse.down();g.mouse.move(m[0]+70,m[1]+10,steps=8);g.wait_for_timeout(60);g.mouse.up();g.wait_for_timeout(300)
    ok('drag turns the board and places nothing',abs(g.evaluate("__cf.yaw")-y0)>15 and json.dumps(g.evaluate("__cf.state"))==s)
    ok('turning rebuilds nothing',g.evaluate("__cf.gl.stats.builds")==n0)
    g.mouse.dblclick(*at(-1.5,3));g.wait_for_timeout(400);ok('double-click beside the board resets the view',abs(g.evaluate("__cf.yaw")-45)<.5,g.evaluate("__cf.yaw"))
    g.evaluate("__cf.setZoom(4,null,null,true)");arm('cobble01');g.mouse.click(*at(2,3,z=.42));ok('clicking works while zoomed in',(cell(2,3)['cap'] or {}).get('id')=='cobble01',cell(2,3));done();g.evaluate("__cf.setZoom(2,null,null,true)")
    # the shapes the board is built from
    span,steps=g.evaluate("""()=>{const make=id=>{const q=[],M=modeller(false,1,0,0,0,0,1,q);M.exact=M.board=true;modelPart(M,CATALOG[id]);M.each();return q};
      const w=make('wallRound'),z=[...new Set(make('wallStairsCF1').filter(p=>p[1]>.29&&p[1]<.301).map(p=>Math.round(p[2]*1e4)/1e4))];return [[Math.min(...w.map(p=>p[0])),Math.min(...w.map(p=>p[1]))],z]}""")
    top=max(steps);ok('round corner wall: both straight ends reach the tile edge',all(abs(v+.4)<1e-6 for v in span),span)
    ok('6in Stairs: 13 equal steps',all(any(abs(top*k/13-z)<2e-3 for z in steps) for k in range(1,14)),steps)
    # the same points on both boards, every kind of part, random views
    res=g.evaluate("""()=>{const e=document.getElementById('setgl'),R=document.getElementById('board').getBoundingClientRect(),set=v=>{e.checked=v;e.dispatchEvent(new Event('change'))},key=t=>t?[t.r,t.c,t.side].join():'';let sd=7,n=0,same=0,hit=0;const rnd=()=>(sd=(sd*16807)%2147483647)/2147483647;
      for(const arm of [null,'riser4','cobble01','wall01','wall3','cornerOuter','wallRound','edgeStraight'])for(let v=0;v<3;v++){__cf.arm(arm);__cf.setView(rnd()*360,22+rnd()*30);
        const P=Array.from({length:100},()=>[R.left+R.width*(.12+.76*rnd()),R.top+R.height*(.1+.7*rnd())]).filter(q=>{const el=document.elementFromPoint(...q);return el&&el.closest('#board')});
        set(true);const a=P.map(q=>key(__cf.pick(...q)));set(false);const c=P.map(q=>key(__cf.pick(...q)));P.forEach((q,i)=>{n++;if(c[i])hit++;if(a[i]===c[i])same++;});}
      __cf.arm(null);return [n,hit,same]}""")
    ok('both boards find the same target (97% or more; the walls differ in shape)',res[2]/res[0]>=.97,res);print('     points, with a target, same:',res)
    ok('setting off = SVG board',g.evaluate("!__cf.gl.on&&document.querySelectorAll('#board .tgt').length===64"))
    g.reload();g.wait_for_timeout(300);ok('the setting is remembered',g.evaluate("!__cf.gl.on"));g.evaluate("(()=>{const e=document.getElementById('setgl');e.checked=true;e.dispatchEvent(new Event('change'))})()");ok('and can be turned on again',g.evaluate("__cf.gl.on"))
    g.evaluate("window.__x=__cf.gl.lose();__x.loseContext()");g.wait_for_timeout(300);ok('graphics card drops out: SVG board takes over',g.evaluate("!__cf.gl.on&&document.querySelectorAll('#board .tgt').length===64"))
    g.evaluate("__x.restoreContext()");g.wait_for_timeout(500);ok('and WebGL comes back',g.evaluate("__cf.gl.on&&!__cf.gl.error"),g.evaluate("__cf.gl.error"))
    g.locator('#m2d').click();ok('2D view hides the WebGL board',g.evaluate("!__cf.gl.on&&document.getElementById('glboard').hidden"));g.locator('#miso').click();ok('Isometric shows it again',g.evaluate("__cf.gl.on"))
    g.set_viewport_size({'width':390,'height':800});g.wait_for_timeout(300)
    ok('phone width: both layers line up',g.evaluate("(()=>{const a=document.getElementById('board').getBoundingClientRect(),b=document.getElementById('glboard').getBoundingClientRect();return Math.max(Math.abs(a.left-b.left),Math.abs(a.top-b.top),Math.abs(a.width-b.width),Math.abs(a.height-b.height))<1.5&&document.documentElement.scrollWidth<=390})()"))
    c=b.new_context(viewport={'width':390,'height':800},has_touch=True,is_mobile=True,device_scale_factor=2);t=c.new_page();t.on('pageerror',lambda e:errs.append(str(e)));t.goto(PAGE+'?gl=1');t.wait_for_timeout(300)
    t.locator('[data-part="riser4"]').first.tap();t.wait_for_timeout(600);x,y=t.evaluate(XY,[3,3,.5,.5,0]);t.touchscreen.tap(x,y);t.wait_for_timeout(100);ok('phone: a tap places a riser',t.evaluate("__cf.state.levels[0].cells[3][3].riser")=='riser4')
    q=b.new_page();q.goto(PAGE);q.wait_for_timeout(200);ok('no graphics card: SVG board, and Settings says so',q.evaluate("!__cf.gl.on&&document.querySelectorAll('#board .tgt').length===64&&document.getElementById('setgl').disabled"),q.evaluate("[__cf.gl.on,__cf.gl.error]"))
    b.close()
print('ERRORS:',errs);sys.exit(1 if bad or errs else 0)
