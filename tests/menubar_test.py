"""File, Edit, View and Help menus: every item, the prompts, redo, keyboard use and phone widths."""
import pathlib
from playwright.sync_api import sync_playwright
URL=pathlib.Path(__file__).resolve().parent.parent.joinpath('dist/map-builder.html').as_uri()
errs=[]
def ok(name,cond,info=''):
    print(('ok   ' if cond else 'FAIL '),name,info if not cond else '')
    if not cond:errs.append(name)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1300,'height':900}); pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto(URL)
    ev=pg.evaluate; st=lambda:ev("JSON.stringify(__cf.state)"); hid=lambda:ev("document.getElementById('modal').hidden"); title=lambda:ev("document.getElementById('mtitle').textContent")
    risers=lambda:ev("__cf.state.levels[0].cells.flat().filter(c=>c.riser).length"); act=lambda:ev("document.activeElement.id||document.activeElement.dataset.cmd")
    def run(m,c): pg.click('#mb-'+m); pg.click(f'[data-cmd={c}]')
    def off(m,c): pg.click('#mb-'+m); r=pg.get_attribute(f'[data-cmd={c}]','aria-disabled')=='true'; pg.keyboard.press('Escape'); return r
    place="for(let c=0;c<3;c++)__cf.place('riser4',{r:0,c})"
    got=ev("[...document.querySelectorAll('.mtop')].map(b=>{b.click();const r=b.textContent+': '+[...b.nextElementSibling.querySelectorAll('.mitem span')].map(e=>e.textContent).join(', ');return r})")
    ok('menus and items',got==['File: New, Export…','Edit: Undo, Redo, Rotate topper, Remove topper or booster, Remove walls, Remove riser and all on it, Clear Board…, Settings…','View: Print List…, Inventory…','Help: Rules, Keyboard shortcuts, About'],got); pg.keyboard.press('Escape')
    ok('empty board: export, undo, redo, clear are off',all(off(*x) for x in (('file','export'),('edit','undo'),('edit','redo'),('edit','clear'),('edit','rotate'),('edit','rmcaps'),('edit','rmwalls'),('edit','rmrisers')))); ok('no panel buttons left in the bar',pg.locator('#menu,.mbtn').count()==0)
    run('file','new'); ok('New on an empty board does not ask',hid())
    # undo and redo
    ev(place); s3=st(); run('edit','undo'); run('edit','undo'); ok('undo twice',risers()==1); run('edit','redo'); ok('redo once',risers()==2); pg.keyboard.press('Control+y'); ok('Ctrl+Y redoes, state is exact',st()==s3 and off('edit','redo'))
    pg.keyboard.press('Control+z'); ok('Ctrl+Z',risers()==2); pg.keyboard.press('Control+Shift+Z'); ok('Ctrl+Shift+Z',st()==s3)
    run('edit','undo'); ev("__cf.place('riser4',{r:4,c:4})"); ok('a new change empties redo',off('edit','redo') and risers()==3)
    # redo inside an edit session: the red X still goes back to the start of it
    s0=st(); pg.locator('[data-part=riser4]').dispatch_event('click'); pg.locator('#board .tgt[data-r="6"][data-c="6"]').first.dispatch_event('click'); ok('placed in an edit',risers()==4); pg.keyboard.press('Control+z'); pg.keyboard.press('Control+y'); ok('undo and redo in an edit',risers()==4)
    pg.click('#editno'); pg.click('#askyes'); ok('red X undoes the edit, redo is empty',st()==s0 and off('edit','redo'))
    # clear board
    run('edit','clear'); ok('Clear Board asks',title()=='Are you sure?' and risers()==3); pg.click('#modal .pane.on [data-close]'); ok('No does nothing',st()==s0 and hid())
    run('edit','clear'); pg.click('#clearyes'); ok('Yes clears',risers()==0 and hid()); run('edit','undo'); ok('undo restores',st()==s0)
    # export, new, and loading the export again
    ev("navigator.clipboard.writeText=async t=>{window.__clip=t;};0"); run('file','export'); pg.click('#exportcopy'); clip=ev("__clip"); ok('export has the map, not the inventory',ev("t=>JSON.stringify(JSON.parse(t).state)",clip)==s0 and '"owned"' not in clip); pg.keyboard.press('Escape'); ok('Esc closes, focus on File',hid() and act()=='mb-file')
    run('file','new'); ok('New asks',title()=='Discard this map?' and risers()==3); pg.click('#modal .pane.on [data-close]'); ok('Cancel keeps the map',st()==s0)
    pg.locator('[data-part=riser4]').dispatch_event('click'); run('file','new'); pg.click('#newyes'); ok('Discard starts a new map, undo is empty, placing stopped',risers()==0 and off('edit','undo') and off('edit','redo') and not pg.is_visible('#editok'))
    pg.click('#mb-view'); pg.click('[data-cmd=print]'); pg.fill('#io',clip); pg.click('#loadjson'); pg.keyboard.press('Escape'); ok('the export loads',st()==s0); pg.reload(); ok('kept after reload',st()==s0)
    # windows
    run('edit','settings'); a=title(); same=pg.is_visible('#setfps'); pg.keyboard.press('Escape'); pg.click('#settingsbtn'); ok('Settings is the toolbar window',same and a==title()=='Settings'); pg.keyboard.press('Escape')
    run('help','keys'); keys=ev("[...document.querySelectorAll('#keys .kcs')].map(s=>s.textContent)"); ok('shortcut table',title()=='Keyboard shortcuts' and all(k in keys for k in ('Ctrl + Z','Ctrl + Y','Ctrl + Shift + Z','Esc','Delete','+')) and pg.locator('#keys tbody tr').count()==28,(keys,pg.locator('#keys tbody tr').count()))
    ok('every key is a keycap, special keys with their symbol',ev("!/[\\[\\]]/.test(document.getElementById('keylist').textContent)&&['Shift','Enter','Backspace','Tab'].every(k=>[...document.querySelectorAll('#keys .kc')].some(e=>e.textContent===k&&e.querySelector('svg')))&&document.querySelectorAll('#keys .kc svg[aria-label$=arrow]').length===4")); pg.screenshot(path='menubar_keys.png'); pg.keyboard.press('Escape')
    run('help','about'); ab=pg.inner_text('#about'); ok('About',all(k in ab for k in ('Version 0.1.0','designed by Philippe Barreyro (pheep)','Tired World Studio','Printable Scenery')) and '©' not in ab); pg.screenshot(path='menubar_about.png'); pg.click('#modal .dclose')
    # tile items in Edit: one tile lists each wall, several tiles share one item
    ev("localStorage.clear()"); pg.reload(); pg.click('#m2d')
    ev("for(let c=0;c<3;c++)__cf.place('riser4',{r:0,c});__cf.place('cobble01',{r:0,c:0});__cf.place('wall01',{r:0,c:0,side:'N'});__cf.place('wall3',{r:0,c:0,side:'Wa'});__cf.place('wall02',{r:0,c:1,side:'S'})")
    tile=lambda r,c,**k:pg.click(f'#board .tgt[data-r="{r}"][data-c="{c}"]',**k); s0=st(); cell=lambda:ev("__cf.state.levels[0].cells[0][0]"); walls=lambda:ev("Object.keys(__cf.state.levels[0].walls).length"); note=lambda:(pg.click('#mb-edit'),pg.inner_text('.mpop:not([hidden]) .mnote').replace('\n',' '),pg.keyboard.press('Escape'))[1]
    tile(0,0); n=note(); ok('Edit says what is on the tile',n=='Tile A1 Cobblestone Topper 01 on 4 Way Riser 6×6' or ('Tile A1' in n and 'Cobblestone' in n and ' on 4 Way' in n),n)
    pg.click('#mb-edit'); got=ev("[...document.querySelectorAll('[data-cmd^=\"wall:\"]')].map(e=>e.innerText.replace('\\n',' / '))"); ok('each wall has its own item',len(got)==2 and any('Remove N wall' in g for g in got) and any('Remove W north half wall' in g for g in got),got); pg.screenshot(path='menubar_edit.png')
    pg.click('[data-cmd="wall:0,0,N"]'); ok('removes just that wall',walls()==2 and ev("!__cf.state.levels[0].walls['0,0,N']")); run('edit','undo'); ok('one undo step',st()==s0)
    a=cell()['cap']['rot']; run('edit','rotate'); ok('rotate topper',cell()['cap']['rot']!=a); run('edit','rmcaps'); ok('remove topper',cell()['cap'] is None); run('edit','rmrisers'); ok('remove riser and its walls',risers()==2 and walls()==1)
    for _ in range(3): run('edit','undo')
    ok('all undone',st()==s0); tile(0,0); tile(0,1,modifiers=['Shift']) if ev("document.querySelector('#selbar').hidden") else tile(0,1,modifiers=['Shift']); n=note(); ok('several tiles',n.startswith('2 tiles selected') and 'A1, A2' in n,n)
    run('edit','rmwalls'); ok('remove walls on both',walls()==0); run('edit','undo'); pg.keyboard.press('Escape'); n=note(); ok('nothing selected',n.startswith('No tile selected'),n)
    # View and Help windows
    run('view','print'); ok('print list opens',title()=='Print list' and pg.is_visible('#own-riser4')); pg.click('#modal .dclose'); ok('focus returns to View',act()=='mb-view')
    run('view','inventory'); ok('inventory opens',title()=='Inventory' and pg.is_visible('#inventory')); pg.keyboard.press('Escape'); run('help','rules'); ok('rules open',title()=='Stacking rules enforced' and pg.is_visible('#rules')); pg.keyboard.press('Escape'); pg.click('#miso')
    # keyboard and pointer
    pg.focus('#mb-file'); pg.keyboard.press('ArrowDown'); ok('Down opens on the first item',act()=='new'); pg.keyboard.press('ArrowUp'); ok('Up wraps',act()=='export'); pg.keyboard.press('ArrowRight'); ok('Right opens the next menu',act()=='undo')
    s1=st(); y=ev("__cf.yaw"); pg.keyboard.press('q'); pg.keyboard.press('Delete'); pg.wait_for_timeout(500); ok('board shortcuts off while a menu is open',st()==s1 and ev("__cf.yaw")==y); pg.keyboard.press('Escape'); ok('Esc returns to the menu button',act()=='mb-edit')
    pg.click('#mb-file'); pg.click('#mb-help'); ok('moving to a menu and clicking leaves it open',pg.is_visible('[data-cmd=about]')); pg.mouse.click(650,700); ok('a click elsewhere closes it',pg.locator('.mpop:visible').count()==0)
    ev("scrollTo(0,500)"); ok('fixed to the top',ev("document.querySelector('header').getBoundingClientRect().top")==0)
    for w in (320,360,412,601,761,900,921,1161):
        cx=b.new_context(viewport={'width':w,'height':740},has_touch=w<700,is_mobile=w<700); q=cx.new_page(); q.on('pageerror',lambda e:errs.append(str(e))); q.goto(URL); q.evaluate("for(let r=0;r<8;r++)for(let c=0;c<8;c++)__cf.place('riser4',{r,c})")
        h=q.evaluate("[document.documentElement.scrollWidth,document.querySelector('header').offsetHeight]"); ok(f'{w}px: bar fits',h[0]<=w and h[1]<=55,h)
        for m in ('file','edit','view','help'):
            q.click('#mb-'+m); r=q.evaluate("(()=>{const e=document.querySelector('.mpop:not([hidden])').getBoundingClientRect();return [e.left,e.right,e.bottom]})()"); ok(f'{w}px: {m} on screen',r[0]>=0 and r[1]<=w and r[2]<=740,r)
        if w==360:
            q.screenshot(path='menubar_m1.png'); q.click('[data-cmd=about]'); q.screenshot(path='menubar_m2.png')
        cx.close()
    b.close()
print('ERRORS:',errs)
raise SystemExit(1 if errs else 0)
