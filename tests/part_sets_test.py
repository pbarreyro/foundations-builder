"""Part set checkboxes in Settings: what they filter, and what they must leave alone."""
import os
from playwright.sync_api import sync_playwright
URL='file://'+os.path.abspath(os.path.join(os.path.dirname(__file__),'..','dist','map-builder.html'))
errs=[]
def ok(name,cond,info=''):
    print(('ok   ' if cond else 'FAIL ')+name,info)
    if not cond: errs.append(name)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])  # add executable_path='/path/to/chrome' if needed
    for w in (1300,360):
        cx=b.new_context(viewport={'width':w,'height':900}); pg=cx.new_page(); pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto(URL)
        pal=lambda:pg.evaluate("[...document.querySelectorAll('#palette .part')].map(e=>e.dataset.part)")
        inv=lambda:pg.evaluate("[...document.querySelectorAll('#inventory .inv')].map(e=>e.dataset.inv)")
        def sets(**k):   # c1, c2, ex = CF1, CF2, CF2 Exp
            pg.click('#settingsbtn')
            for n,i in (('c1',0),('c2',1),('ex',2)):
                if n in k: pg.set_checked(f'#set-{i}',k[n])
            pg.keyboard.press('Escape')
        ok(f'{w}: all on at first',len(pal())==59)
        pg.click('#settingsbtn'); ok(f'{w}: labels',pg.evaluate("[...document.querySelectorAll('.setchk b')].map(e=>e.textContent)")==['Core','Core 2','Core Expansion'],pg.inner_text('#setsets').replace('\n',' | '))
        ok(f'{w}: fits',not pg.evaluate("document.documentElement.scrollWidth>innerWidth")); pg.screenshot(path=f'sets_{w}.png'); pg.keyboard.press('Escape')
        # place one part from each set, count an Expansion part, then hide sets
        pg.evaluate("__cf.place('riserRound',{r:0,c:0});__cf.place('riser4',{r:2,c:2});__cf.place('cobble01',{r:2,c:2})")
        pg.click('#mb-view'); pg.click('[data-cmd=inventory]'); pg.fill('#inv-riserRound','5'); pg.fill('#inv-riser4','2'); pg.keyboard.press('Escape')
        board=pg.inner_html('#board'); st=pg.evaluate("JSON.stringify(__cf.state)"); bom=pg.evaluate("document.getElementById('bom').innerText")
        sets(ex=False); a=pal(); ok(f'{w}: CF2 Exp hidden','riserRound' not in a and 'cobble01' in a and len(a)==43,len(a))
        ok(f'{w}: board, layout and print list unchanged',pg.inner_html('#board')==board and pg.evaluate("JSON.stringify(__cf.state)")==st and pg.evaluate("document.getElementById('bom').innerText")==bom)
        pg.click('#mb-view'); pg.click('[data-cmd=inventory]'); ok(f'{w}: inventory filtered, total follows','riserRound' not in inv() and pg.inner_text('#invtotal')=='2 parts in total',pg.inner_text('#invtotal')); pg.keyboard.press('Escape')
        sets(c2=False); a=pal(); ok(f'{w}: only CF1, shared parts stay','riser4' in a and 'cobble01' not in a and 'cf1Top01' in a,len(a))
        pg.keyboard.press('/'); pg.fill('#search','skull'); ok(f'{w}: search says sets are hidden','hidden in Settings' in pg.inner_text('#palette')); pg.fill('#search',''); pg.keyboard.press('Escape')
        sets(c1=False); ok(f'{w}: none on','All part sets are hidden' in pg.inner_text('#palette'))
        pg.reload(); pg.click('#settingsbtn'); ok(f'{w}: remembered',not any(pg.is_checked(f'#set-{i}') for i in range(3)) and pg.evaluate("JSON.stringify(__cf.state)")==st); pg.keyboard.press('Escape')
        sets(c1=True,c2=True,ex=True); pg.click('#mb-view'); pg.click('[data-cmd=inventory]'); ok(f'{w}: hidden count comes back',pg.input_value('#inv-riserRound')=='5' and len(pal())==59); pg.keyboard.press('Escape')
        # hiding the set of the part being placed stops placing and keeps the board
        pg.locator('[data-part=cobbleRound]').dispatch_event('click'); armed=pg.is_visible('#editok'); sets(ex=False)
        ok(f'{w}: placing stops when its set is hidden',armed and not pg.is_visible('#editok') and pg.evaluate("JSON.stringify(__cf.state)")==st)
        # a save from before this setting shows everything
        pg.evaluate("()=>{const d=JSON.parse(localStorage.getItem('cfmb.v1'));delete d.set.hide;localStorage.setItem('cfmb.v1',JSON.stringify(d));}"); pg.reload(); ok(f'{w}: old save shows all',len(pal())==59)
        cx.close()
    b.close()
print('ERRORS:',errs)
raise SystemExit(1 if errs else 0)
