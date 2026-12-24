from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1300,'height':1000}); pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','map-builder.html'))+''); pg.evaluate("localStorage.clear()"); pg.reload()
    vis=lambda s:pg.is_visible(s)
    risers=lambda:pg.evaluate("__cf.state.levels[0].cells.flat().filter(c=>c.riser).length")
    caps=lambda:pg.evaluate("__cf.state.levels[0].cells.flat().filter(c=>c.cap).length")
    def cell(r,c): return pg.evaluate("([r,c])=>{const e=document.querySelector(`#board .tgt[data-r='${r}'][data-c='${c}']`).getBoundingClientRect();return [e.x+e.width/2,e.y+e.height/2]}",[r,c])
    print('start: ok/x visible:',vis('#editok'),vis('#editno'),'| (should be False False)')
    pg.evaluate("__cf.place('riser4',{r:7,c:7})")   # pre-existing work, before any edit
    pg.locator('[data-part=riser4]').dispatch_event('click'); pg.wait_for_timeout(500)
    print('part picked: ok/x visible:',vis('#editok'),vis('#editno'),'| ok bg',pg.evaluate("getComputedStyle(document.getElementById('editok')).backgroundColor"),'x bg',pg.evaluate("getComputedStyle(document.getElementById('editno')).backgroundColor"))
    pg.screenshot(path='edit_toolbar.png',clip={'x':300,'y':880,'width':700,'height':120})
    pg.mouse.click(*cell(0,0)); pg.mouse.click(*cell(0,1)); print('placed 2 ->',risers(),'risers (3 incl. earlier)')
    # --- green check
    pg.click('#editok'); print('CHECK: visible buttons',vis('#editok'),'| armed none:',pg.evaluate("document.querySelector('.part.armed')===null"),'| risers kept',risers(),'| toast:',pg.inner_text('#toast'),'| no prompt:',not vis('#ask'))
    # --- red X, with changes, answer No (keep)
    pg.locator('[data-part=riser4]').dispatch_event('click'); pg.wait_for_timeout(300); pg.mouse.click(*cell(1,0)); pg.mouse.click(*cell(1,1)); pg.mouse.click(*cell(1,2))
    pg.click('#editno'); pg.wait_for_timeout(100); print('X w/ changes: prompt shown',vis('#ask'),'| text:',pg.inner_text('#asktext')); pg.screenshot(path='edit_prompt.png',clip={'x':50,'y':40,'width':1200,'height':700})
    print('  focus on safe default:',pg.evaluate("document.activeElement.id"),'| still armed behind prompt:',pg.evaluate("!!document.querySelector('.part.armed')"))
    pg.click('#askno'); print('  NO -> changes kept: risers',risers(),'| view state (buttons hidden):',not vis('#editok'),'| prompt closed',not vis('#ask'))
    # --- red X, with changes, answer Yes (revert)
    pg.locator('[data-part=riser4]').dispatch_event('click'); pg.wait_for_timeout(300); pg.mouse.click(*cell(2,0)); pg.mouse.click(*cell(2,1))
    pg.locator('[data-part=planks01]').dispatch_event('click'); pg.wait_for_timeout(200); pg.mouse.click(*cell(2,0))   # switch part mid-edit: same session
    print('before X: risers',risers(),'caps',caps()); pg.click('#editno'); print('  prompt:',pg.inner_text('#asktext')[:60]); pg.click('#askyes')
    print('  YES -> reverted: risers',risers(),'caps',caps(),'(expect 6,0) | view state',not vis('#editok'),'| toast:',pg.inner_text('#toast'))
    print('  undo history restored (undo removes the earlier 1-riser...):',end=' '); pg.click('#undo'); print('risers after one undo',risers())
    # --- red X with no changes: no prompt
    pg.locator('[data-part=riser4]').dispatch_event('click'); pg.wait_for_timeout(300); pg.click('#editno'); print('X w/o changes: prompt',vis('#ask'),'| view state',not vis('#editok'),'| toast:',pg.inner_text('#toast'))
    # --- keep editing option + Esc behaviour
    pg.locator('[data-part=riser4]').dispatch_event('click'); pg.wait_for_timeout(300); pg.mouse.click(*cell(4,4)); pg.keyboard.press('Escape'); print('Esc w/ changes opens prompt:',vis('#ask'))
    pg.click('#askback'); print('  keep editing: prompt closed',not vis('#ask'),'| still editing',vis('#editok'))
    pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); print('  Esc inside prompt = keep editing:',not vis('#ask'),vis('#editok'))
    pg.keyboard.press('Escape'); pg.click('#askyes'); print('  Esc, Yes -> reverted:',risers())
    # drag-fill counts as one change; undo button inside the edit keeps semantics
    pg.locator('[data-part=riser4]').dispatch_event('click'); pg.wait_for_timeout(300)
    x0,y0=cell(3,0); pg.mouse.move(x0,y0); pg.mouse.down(); pg.mouse.move(*cell(5,2),steps=8); pg.mouse.up()
    pg.click('#undo'); print('fill then toolbar undo -> risers',risers(),'| X w/o net change -> prompt?',end=' '); pg.click('#editno'); print(vis('#ask'))
    # toggling the same part in the palette ends the edit and keeps work
    pg.mouse.click(*cell(0,5)) if vis('#ask') is False else None
    pg.locator('[data-part=riser4]').dispatch_event('click'); pg.wait_for_timeout(300); pg.mouse.click(*cell(6,6)); n=risers(); pg.locator('[data-part=riser4]').dispatch_event('click'); print('click selected part again = save:',risers()==n,not vis('#editok'))
    # toolbar (always docked under the board) while editing + persistence
    pg.locator('[data-part=riser4]').dispatch_event('click'); pg.wait_for_timeout(300); print('docked: ok/x shown',vis('#editok'),vis('#editno')); pg.click('#editno'); pg.reload(); print('after reload: view state',not vis('#editok'))
    # phone width fits
    p2=b.new_page(viewport={'width':390,'height':844}); p2.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','map-builder.html'))+''); p2.evaluate("localStorage.clear()"); p2.reload(); p2.click('[data-part=riser4]'); p2.wait_for_timeout(400)
    r=p2.evaluate("(()=>{const e=document.getElementById('toolbar').getBoundingClientRect();return [Math.round(e.x),Math.round(e.width)]})()"); print('phone toolbar x,w',r,'fits:',r[0]>=0 and r[0]+r[1]<=390); p2.screenshot(path='edit_phone.png',clip={'x':0,'y':700,'width':390,'height':144})
    b.close()
print('ERRORS',errs)
