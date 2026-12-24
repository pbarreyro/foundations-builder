from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox']);pg=b.new_page(viewport={'width':1180,'height':900})
    pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None);pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','map-builder.html')));pg.evaluate("localStorage.clear()");pg.reload()
    def part(i): pg.locator(f'[data-part="{i}"]').dispatch_event('click')
    # 2x2 of risers
    part('riser4')
    for cell in ['D4','D5','E4']: pass
    n=lambda: pg.evaluate("Object.keys(__cf.state.levels[0].walls).length")
    pass
    for mode in ['2d','iso']:
        pg.click('#m2d' if mode=='2d' else '#miso')
        pg.evaluate("localStorage.clear()")
    # place risers through the UI in 2D
    pg.click('#m2d')
    def cellsel(r,c): return f'#board .tgt[data-r="{r}"][data-c="{c}"]'
    for rc in [(3,3),(3,4),(4,3)]: pg.click(cellsel(*rc))
    part('cornerOuter')
    cnt=pg.evaluate("document.querySelectorAll('#board .etgt').length");print('corner targets (2D):',cnt,'valid:',pg.evaluate("document.querySelectorAll('#board .etgt.valid').length"))
    pg.locator('#board .etgt.valid[data-r="3"][data-c="3"][data-side="NW"]').dispatch_event('click')
    print('walls:',pg.evaluate("JSON.stringify(__cf.state.levels[0].walls)"))
    pg.screenshot(path='/tmp/corner_2d.png')
    # wall on N should now be blocked at D4(3,3)
    part('wallCF1')
    print('N wall on D4 target present valid?',pg.evaluate("!!document.querySelector('#board .etgt.valid[data-r=\"3\"][data-c=\"3\"][data-side=\"N\"]')"))
    part('cornerInner')
    # E5 is empty, with D5 to the north and E4 to the west: the only inside corner on this board
    tg=pg.evaluate("[...document.querySelectorAll('#board .etgt')].map(e=>[e.dataset.r,e.dataset.c,e.dataset.side,e.classList.contains('valid')].join())")
    print('inner corner targets:',tg);assert tg==['4,4,NW,true'],tg
    pg.locator('#board .etgt.valid').dispatch_event('click')
    assert pg.evaluate("__cf.state.levels[0].walls['4,4,NW']")=='cornerInner'
    # remove it through the riser it clips to, undo, then through the empty cell it stands in
    pg.click('#editok');pg.click(cellsel(3,4));pg.click('#menu button[data-open="cell"]')
    assert 'NW in E5' in pg.inner_text('#inspector');pg.click('#inspector [data-key="4,4,NW"]');assert n()==1
    pg.keyboard.press('Escape');pg.click('#undo');assert n()==2
    pg.click(cellsel(4,4));assert '(1)' in pg.inner_text('#selbar [data-bulk="walls"]');pg.click('#selbar [data-bulk="walls"]');assert n()==1
    pg.click('#undo');assert n()==2;pg.keyboard.press('Escape')
    part('cornerOuter')
    pg.click('#editok')
    print('walls:',pg.evaluate("JSON.stringify(__cf.state.levels[0].walls)"))
    pg.click('#miso');pg.wait_for_timeout(300);pg.screenshot(path='/tmp/corner_iso.png')
    part('cornerOuter');pg.wait_for_timeout(200);pg.screenshot(path='/tmp/corner_iso_armed.png');pg.click('#editok')
    pg.click('#menu button:has-text("Print list")');pg.wait_for_timeout(200)
    print('bom clip row:',pg.evaluate("[...document.querySelectorAll('#modal tr, #modal li, #modal .row')].map(e=>e.textContent.trim().replace(/\\s+/g,' ')).filter(t=>/clip|Corner/i.test(t)).join(' | ')"))
    pg.keyboard.press('Escape')

    # a layout saved before the Inner corner moved: the piece on an outside corner is taken off, with a notice
    pg.evaluate("()=>{const d=JSON.parse(localStorage.getItem('cfmb.v1'));d.state.levels[0].walls['3,4,NE']='cornerInner';localStorage.setItem('cfmb.v1',JSON.stringify(d));}")
    pg.reload();msg=pg.inner_text('#toast');print('notice:',msg);assert 'Square Corner Inner @ D5 NE' in msg and n()==2
    pg.reload();assert not pg.evaluate("document.getElementById('toast').classList.contains('on')")

    b.close()
print('ERRORS',errs)
