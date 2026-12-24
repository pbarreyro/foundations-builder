"""6in walls and stairs across the joint between two risers: real clicks in both views, removal from either tile, undo."""
import os
from playwright.sync_api import sync_playwright
errs=[]
PAGE='file://'+os.path.abspath(os.path.join(os.path.dirname(__file__),'..','dist','map-builder.html'))
# centre of a target's clickable part, in client pixels (iso: the top face, which is drawn last)
MID="""([r,c,s])=>{const g=document.querySelector(`#board .etgt.valid[data-r="${r}"][data-c="${c}"][data-side="${s}"]`);if(!g)return null;
 const b=g.querySelector(':scope > :last-child').getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2];}"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox']);pg=b.new_page(viewport={'width':1180,'height':1000})
    pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None);pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(PAGE);pg.evaluate("localStorage.clear()");pg.reload()
    part=lambda i:pg.locator(f'[data-part="{i}"]').dispatch_event('click')
    walls=lambda:pg.evaluate("__cf.state.levels[0].walls")
    def click(r,c,s):
        at=pg.evaluate(MID,[r,c,s]);assert at,(r,c,s,'no target');pg.mouse.move(*at);pg.wait_for_timeout(60);txt=pg.inner_text('#status');pg.mouse.click(*at);return txt
    pg.evaluate("()=>{for(const [r,c] of [[3,3],[3,4]])__cf.place('riser4',{r,c});}")
    for mode in ['2d','iso']:
        pg.click('#m'+mode);part('wallStairsCF1')
        sides=pg.evaluate("[...document.querySelectorAll('#board .etgt.valid')].map(e=>e.dataset.r+e.dataset.c+e.dataset.side).sort().join()")
        assert sides=='33N,33Nba,33S,33Sba,33W,34E,34N,34S',sides
        # the joint is the bigger target, in both views
        wide=lambda k:pg.evaluate("k=>{const b=document.querySelector(`#board .etgt.valid[data-r='3'][data-c='3'][data-side='${k}'] > :last-child`).getBoundingClientRect();return b.width}",k)
        assert wide('Sba')>1.4*wide('S'),(wide('Sba'),wide('S'))
        t=click(3,3,'Sba');assert 'across D4-D5' in t,t
        assert walls()=={'3,3,Sba':'wallStairsCF1'},walls()
        pg.screenshot(path=f'/tmp/joint_{mode}.png')
        # both faces are taken now, so only the joint itself is offered on that side
        assert pg.evaluate("[...document.querySelectorAll('#board .etgt.valid')].map(e=>e.dataset.side).filter(s=>s[0]==='S').join()")=='Sba'
        pg.click('#undo');assert walls()=={}
        # the face targets beside the joint still place a wall on one riser
        click(3,3,'S');click(3,4,'S');assert set(walls())=={'3,3,S','3,4,S'},walls()
        assert not pg.evaluate(MID,[3,3,'Sba'])
        pg.click('#undo');pg.click('#undo');pg.click('#editok')
    # every joint and face target on a bigger block is really clickable at its middle, seen from several angles
    pg.evaluate("()=>{for(const [r,c] of [[3,5],[4,3],[4,4],[4,5]])__cf.place('riser4',{r,c});}");part('wall01')
    for yaw in (20,45,135,225,300):
        pg.evaluate("y=>__cf.setView(y,40)",yaw)
        bad=pg.evaluate("""()=>[...document.querySelectorAll('#board .etgt.valid')].filter(g=>{const b=g.querySelector(':scope > :last-child').getBoundingClientRect();
          const e=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return !(e&&e.closest('.etgt')===g);}).map(g=>g.dataset.r+g.dataset.c+g.dataset.side)""")
        n=pg.locator('#board .etgt.valid').count();print('yaw',yaw,'targets',n,'not clickable at the middle:',bad);assert n==16 and not bad
    pg.click('#editok')
    # remove it through the second riser; the selection bar and the cell panel both know about it
    pg.evaluate("__cf.place('wall01',{r:4,c:3,side:'Sba'})");pg.click('#m2d')
    pg.click('#board .tgt[data-r="4"][data-c="4"]');assert '(1)' in pg.inner_text('#selbar [data-bulk="walls"]')
    pg.click('#menu button[data-open="cell"]');txt=pg.inner_text('#inspector');assert 'across E4-E5' in txt,txt
    pg.click('#inspector [data-key="4,3,Sba"]');assert walls()=={}
    pg.keyboard.press('Escape');pg.click('#undo');assert list(walls())==['4,3,Sba']
    pg.reload();assert list(walls())==['4,3,Sba']   # saved and accepted on load
    b.close()
print('ERRORS',errs)
raise SystemExit(1 if errs else 0)
