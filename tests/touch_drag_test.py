# Dragging across cells with a finger, on a phone: still works after a pinch that began as a turn, and after a finger whose lift was never reported.
from playwright.sync_api import sync_playwright
import pathlib
U=pathlib.Path(__file__).resolve().parent.parent.joinpath('dist/map-builder.html').as_uri();bad=[]
def ok(n,c,x=''):
    print('PASS' if c else 'FAIL',n,'' if c else x)
    if not c:bad.append(n)
AT="""([r,c])=>{const m=document.getElementById('board').getScreenCTM(),i=__cf.camInfo();if(__cf.mode!=='iso'){const q=document.querySelector(`#board .tgt[data-r="${r}"][data-c="${c}"]`).getBoundingClientRect();return [q.x+q.width/2,q.y+q.height/2]}
  const h=__cf.state.levels[0].cells[r][c].riser?.42:0,x=c+.5-4,y=r+.5-4,a=x*i.cs-y*i.sn,b=x*i.sn+y*i.cs;return [m.a*(i.OX+a*i.KS*i.U)+m.e,m.d*(i.OY+b*i.KS*i.U*i.sp-h*i.KS*i.U*i.cp)+m.f]}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'])
    for name,q,m in (('webgl','?gl=1','miso'),('svg','','miso'),('2d','','m2d')):
        x=b.new_context(viewport={'width':412,'height':860},is_mobile=True,has_touch=True);g=x.new_page();c=x.new_cdp_session(g);g.on('pageerror',lambda e:ok('no page error',False,str(e)));ev=g.evaluate;w=g.wait_for_timeout
        g.goto(U+q);w(300);g.tap('#'+m);w(200)
        T=lambda t,*qs:c.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[{'x':a[0],'y':a[1],'id':i} for i,a in enumerate(qs)]})
        def drag(r0,c0,r1,c1):
            a,z=ev(AT,[r0,c0]),ev(AT,[r1,c1]);T('touchStart',a)
            for i in range(1,11):T('touchMove',[a[j]+(z[j]-a[j])*i/10 for j in (0,1)]);w(12)
            T('touchEnd');w(250);return ev("__cf.state.levels[0].cells.flat().filter(c=>c.riser).length")
        idle=lambda:(ev("__cf.arm(null)"),g.keyboard.press('Escape'),w(600))   # nothing armed or selected, back at the full view
        def pinch():   # one finger starts to turn the board, then a second one lands
            T('touchStart',[150,420])
            for i in range(6):T('touchMove',[150+i*5,420]);w(12)
            T('touchStart',[175,420],[260,420])
            for i in range(4):T('touchMove',[175-i,420],[260+i,420]);w(12)
            T('touchEnd',[172,420]);T('touchEnd');w(400)
        ev("__cf.arm('riser4')");n=drag(1,1,2,2);ok(name+': fills a block',n==4,n)
        idle();pinch();ev("__cf.arm('riser4')");n=drag(1,4,2,5);ok(name+': fills a block after a pinch',n==8,n)
        ev("document.getElementById('board').dispatchEvent(new PointerEvent('pointerdown',{pointerId:99,pointerType:'touch',isPrimary:true,clientX:200,clientY:400,bubbles:true}))")
        n=drag(5,1,6,2);ok(name+': fills a block after a lost finger',n==12,n)
        idle();pinch();g.tap('#selmode');w(200);drag(1,1,2,2);ok(name+': selects a block after a pinch','4 tiles' in g.inner_text('#status'),g.inner_text('#status'))
        x.close()
print('errors',bad);raise SystemExit(bool(bad))
