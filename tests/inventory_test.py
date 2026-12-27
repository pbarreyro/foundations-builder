"""Inventory panel: groups match the parts list, - / + / typing, limits, link with the print list, persistence, phone widths."""
import os
from playwright.sync_api import sync_playwright
URL='file://'+os.path.abspath(os.path.join(os.path.dirname(__file__),'..','dist','map-builder.html'))
errs=[]
def ok(name,cond,info=''):
    print(('ok   ' if cond else 'FAIL ')+name,info)
    if not cond: errs.append(name)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])  # add executable_path='/path/to/chrome' if needed
    pg=b.new_page(viewport={'width':1300,'height':900}); pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto(URL); pg.evaluate("localStorage.clear()"); pg.reload()
    row=lambda i:f'[data-inv={i}]'
    val=lambda i:pg.input_value('#inv-'+i)
    step=lambda i,n:pg.click(f'{row(i)} [data-step="{n}"]')
    pg.click('#mb-view'); pg.click('[data-cmd=inventory]'); ok('panel opens',pg.is_visible('#inventory') and pg.inner_text('#mtitle').upper()=='INVENTORY')
    same=pg.evaluate("""()=>{const read=(root,sel,key)=>{const o=[];let g='';for(const e of document.querySelector(root).children){if(e.className==='grp')g=(e.firstElementChild||e).textContent;else if(e.matches(sel))o.push(g+'/'+e.dataset[key]);}return o;};
      const a=read('#palette','.part','part'),i=read('#inventory','.inv','inv');return {pal:a.length,inv:i.length,same:a.every((x,k)=>x===i[k]),extra:i.slice(a.length)};}""")
    ok('same groups and order as the parts list',same['same'] and same['pal']>50,same)
    ok('minus is off at 0',pg.is_disabled(row('riser4')+' [data-step="-1"]'))
    for _ in range(3): step('riser4',1)
    step('riser4',-1); ok('plus x3, minus x1 = 2',val('riser4')=='2')
    pg.click('#inv-cobble01'); pg.keyboard.type('12'); ok('typing keeps focus',pg.evaluate("document.activeElement.id")=='inv-cobble01' and val('cobble01')=='12')
    pg.keyboard.press('ArrowUp'); ok('arrow up adds one',val('cobble01')=='13')
    ok('totals',pg.inner_text('#invtotal')=='15 parts in total' and pg.inner_text('[data-invsum=Toppers]')=='13',pg.inner_text('#invtotal'))
    pg.fill('#inv-cobble02',''); pg.click('#invsearch'); ok('emptied box returns to 0',val('cobble02')=='0')
    pg.fill('#inv-cobble02','-5'); pg.click('#invsearch'); ok('negative becomes 0',val('cobble02')=='0')
    pg.fill('#inv-cobble02','123456'); pg.click('#invsearch'); ok('capped at 9999',val('cobble02')=='9999' and pg.is_disabled(row('cobble02')+' [data-step="1"]')); pg.fill('#inv-cobble02','0')
    pg.fill('#invsearch','skull'); ok('search filters',pg.evaluate("document.querySelectorAll('.inv').length")==1 and pg.inner_text('#invtotal')=='15 parts in total')
    pg.fill('#invsearch','zzz'); ok('no match text','No parts match' in pg.inner_text('#inventory')); pg.fill('#invsearch','')
    n=pg.evaluate("[...document.querySelectorAll('.inv .nm')].filter(e=>e.textContent.startsWith('6″')).length")
    for t in ('6″','6"','6in','6 in','6 inch'):
        pg.fill('#invsearch',t)
        ok('search '+t+' finds the 6″ parts',pg.evaluate("[...document.querySelectorAll('.inv')].length")==n and n==16,n)
    pg.fill('#invsearch','6in topper 02'); ok('search with an old name',pg.evaluate("[...document.querySelectorAll('.inv')].map(e=>e.dataset.inv).join()")=='cf1Top02'); pg.fill('#invsearch','')
    ok('no part name still says in',pg.evaluate("[...document.querySelectorAll('.nm')].every(e=>!/\\din /.test(e.textContent))"))
    ok('count survives a search',val('riser4')=='2')
    pg.focus('#inventory .stepper button[data-step="1"]'); pg.evaluate("[...document.querySelectorAll('#inventory .stepper button')].pop().focus()"); pg.keyboard.press('Tab')
    ok('tab stays in the dialog',pg.evaluate("document.getElementById('modal').contains(document.activeElement)"))
    pg.keyboard.press('Escape'); ok('Esc closes, focus returns',pg.evaluate("document.getElementById('modal').hidden && document.activeElement.id==='mb-view'"))
    pg.evaluate("for(let c=0;c<4;c++)__cf.place('riser4',{r:0,c});")
    pg.click('#mb-view'); ok('View shows what is left to print, less the inventory',pg.inner_text('[data-cmd=print] kbd')=='2 to print',pg.inner_text('[data-cmd=print]')); pg.keyboard.press('Escape')
    pg.click('#mb-view'); pg.click('[data-cmd=print]'); ok('print list shows the count',pg.input_value('#own-riser4')=='2')
    pg.fill('#own-riser4','3'); pg.click('#mb-view'); pg.click('[data-cmd=inventory]'); ok('print list edits show in the inventory',val('riser4')=='3')
    pg.reload(); pg.click('#mb-view'); pg.click('[data-cmd=inventory]'); ok('kept after reload',val('riser4')=='3' and val('cobble01')=='13')
    pg.screenshot(path='inventory_desktop.png')
    pg.click('#mb-view'); pg.click('[data-cmd=print]'); pg.click('#copyjson'); ok('copied layout has no counts','"owned"' not in pg.input_value('#io') and '"state"' in pg.input_value('#io'))
    counts=lambda:pg.evaluate("JSON.stringify(JSON.parse(localStorage.getItem('cfmb.v1')).owned)"); before=counts()
    for name,extra in (('without counts',{}),('with older counts',{'owned':{'riser4':99,'wall01':7}})):
        import json
        d=json.loads(pg.input_value('#io')); d.pop('owned',None); d['state']['levels'][0]['cells'][0][0]['riser']=None; d.update(extra)
        pg.fill('#io',json.dumps(d)); pg.click('#loadjson')
        ok('loading a layout '+name+' loads the board, keeps the inventory',counts()==before and pg.evaluate("__cf.state.levels[0].cells[0][0].riser")is None and pg.evaluate("!!__cf.state.levels[0].cells[0][1].riser") and pg.input_value('#own-riser4')=='3')
    for w,touch in ((390,True),(360,True),(768,False)):
        cx=b.new_context(viewport={'width':w,'height':780},has_touch=touch,is_mobile=touch); q=cx.new_page(); q.on('pageerror',lambda e:errs.append(str(e))); q.goto(URL); q.click('#mb-view'); q.click('[data-cmd=inventory]')
        m=q.evaluate("""()=>{const d=document.querySelector('#modal .dlg').getBoundingClientRect(),x=document.querySelector('.dclose').getBoundingClientRect();return {over:document.documentElement.scrollWidth>innerWidth,l:d.left,r:d.right,top:d.top,bottom:d.bottom,close:!!document.elementFromPoint(x.x+x.width/2,x.y+x.height/2).closest('.dclose'),
          clip:[...document.querySelectorAll('.inv')].filter(e=>e.scrollWidth>e.clientWidth+1||e.getBoundingClientRect().right>d.right).length}}""")
        ok(f'fits {w}px',not m['over'] and m['l']>=0 and m['r']<=w and m['clip']==0 and m['bottom']<=781 and m['close'],m)
        q.click('[data-inv=clip] [data-step="1"]'); ok(f'last row reachable at {w}px',q.input_value('#inv-clip')=='1')
        q.evaluate("document.querySelector('.dbody').scrollTop=0"); q.screenshot(path=f'inventory_{w}.png'); cx.close()
    b.close()
print('ERRORS:',errs)
raise SystemExit(1 if errs else 0)
