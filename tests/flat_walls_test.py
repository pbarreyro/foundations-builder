# The 2D board draws walls, corners and stairs from above at their real footprint: on every face, how far each part reaches out of its
# riser must match the measured part. Hovering a target for stairs shows that reach, and tile names stay on top of the stairs.
import os
from playwright.sync_api import sync_playwright
PAGE='file://'+os.path.abspath(os.path.join(os.path.dirname(__file__),'..','dist','map-builder.html'))
# part: (how far it sticks out, how long it is along the face), in risers
WANT={'wallStair':(.63,1),'wallStairsCF1':(.30,1),'wall01':(.20,1),'wallCF1':(.20,1),'wall3':(.20,.5)}
BOX="""()=>{const w=[...document.querySelectorAll('#board .fw')];if(w.length!==1)return null;const b=w[0].getBoundingClientRect(),t=document.querySelector('#board .tgt[data-r="3"][data-c="3"]').getBoundingClientRect(),k=t.width;
 return {N:(t.top-b.top)/k,S:(b.bottom-t.bottom)/k,W:(t.left-b.left)/k,E:(b.right-t.right)/k,w:b.width/k,h:b.height/k,in:[t.left-b.left,b.right-t.right,t.top-b.top,b.bottom-t.bottom].map(v=>v/k)}}"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox']); g=b.new_page(viewport={'width':1300,'height':1100}); errs=[]; g.on('pageerror',lambda e:errs.append(str(e)))
    g.goto(PAGE); g.evaluate("document.getElementById('m2d').click()")
    n=0
    for part,(reach,long) in WANT.items():
        for side in 'NESW':
            for half in (['a','b'] if long<1 else ['','ba'] if part!='wallCF1' else ['']):
                g.evaluate("localStorage.clear()"); g.reload(); g.evaluate("document.getElementById('m2d').click()")
                ok=g.evaluate("([p,s])=>{for(const [r,c] of [[3,3],[3,4],[4,3]])if(r===3&&c===3||s.length>2)__cf.place('riser4',{r,c});return __cf.place(p,{r:3,c:3,side:s})}",[part,side+half])
                q=g.evaluate(BOX)
                if q is None and half=='ba': continue   # this joint has a riser in front of it
                assert q,(part,side+half,ok); along=q['w'] if side in 'NS' else q['h']
                assert abs(q[side]-reach)<.045,(part,side+half,'reaches',q[side],'wanted',reach)
                assert abs(along-long)<.06,(part,side+half,'length',along)
                n+=1
    print('footprints checked:',n)
    # hover shows the reach; the name of the tile under the stairs is drawn after them
    g.evaluate("localStorage.clear()"); g.reload(); g.evaluate("document.getElementById('m2d').click();__cf.place('riser4',{r:3,c:3});__cf.arm('wallStair')")
    t=g.locator('.etgt.valid[data-side="S"][data-r="3"]'); t.locator(':scope > rect:not(.span)').hover(); g.wait_for_timeout(150)
    r=g.evaluate("()=>{const e=document.querySelector('.etgt.valid[data-side=\"S\"][data-r=\"3\"]'),s=[...e.querySelectorAll('.span')].pop(),t=document.querySelector('.etgt[data-side=\"S\"]');return {op:+getComputedStyle(s).opacity,h:s.getBoundingClientRect().height/(document.querySelector('#board').getScreenCTM().a*70)}}")
    assert r['op']>.5 and abs(r['h']-.63)<.03,r
    t.dispatch_event('click'); g.wait_for_timeout(100)
    assert g.evaluate("()=>{const w=document.querySelector('#board .fw'),t=[...document.querySelectorAll('#board .lab')].find(e=>e.textContent==='E4');return !!(w.compareDocumentPosition(t)&4)&&t.hasAttribute('stroke')}"),'the name E4 must be above the stairs'
    print('hover and names: OK'); b.close()
print('ERRORS',errs); assert not errs
