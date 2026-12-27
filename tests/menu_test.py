from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])  # add executable_path='/path/to/chrome' if needed
    pg=b.new_page(viewport={'width':1300,'height':900}); pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','map-builder.html'))); pg.evaluate("localStorage.clear()"); pg.reload()
    print('panels below grid:',pg.evaluate("[...document.querySelectorAll('.app > *')].map(e=>e.id||e.className)"),'| old .panels gone:',pg.evaluate("!document.querySelector('.panels')"))
    print('modal hidden at start:',pg.evaluate("document.getElementById('modal').hidden"))
    pg.evaluate("for(let r=0;r<2;r++)for(let c=0;c<3;c++){__cf.place('riser4',{r,c});}"); pg.evaluate("__cf.place('cobble01',{r:0,c:0});__cf.place('wall02',{r:0,c:1,side:'N'})")
    pg.mouse.click(*pg.evaluate("()=>{const e=document.querySelector('#board .tgt[data-r=\"1\"][data-c=\"2\"]').getBoundingClientRect();return [e.x+e.width/2,e.y+e.height/2]}"))
    pg.click('#mb-view'); pg.click('[data-cmd=print]'); pg.wait_for_timeout(200)
    r=lambda s:pg.evaluate("(s)=>{const e=document.querySelector(s).getBoundingClientRect();return [Math.round(e.x),Math.round(e.y),Math.round(e.width),Math.round(e.height)]}",s)
    print('print modal: visible',pg.is_visible('#modal'),'| title:',pg.inner_text('#mtitle'),'| inside stage:',pg.evaluate("document.getElementById('stage').contains(document.getElementById('modal'))"),'| dlg rect',r('#modal .dlg'),'stage rect',r('#stage'))
    print('bom rows:',pg.evaluate("document.querySelectorAll('#bom tbody tr').length"),'| focus in dialog:',pg.evaluate("document.getElementById('modal').contains(document.activeElement)"))
    pg.screenshot(path='menu_print.png')
    # edit "owned" inside the modal, count updates in the menu badge
    pg.fill('#own-riser4','2'); assert pg.input_value('#own-riser4')=='2'
    # board is blocked while modal open: a click on a cell does nothing
    n=pg.evaluate("__cf.state.levels[0].cells.flat().filter(c=>c.cap).length"); pg.click('#modal .backdrop',position={'x':20,'y':400}); print('backdrop click closes:',pg.evaluate("document.getElementById('modal').hidden"))
    pg.click('#mb-edit'); pg.screenshot(path='menu_edit.png'); pg.click('[data-cmd=rmrisers]'); print('remove riser from the Edit menu -> risers',pg.evaluate("__cf.state.levels[0].cells.flat().filter(c=>c.riser).length")); pg.click('#mb-help'); pg.click('[data-cmd=rules]')
    pg.keyboard.press('r'); pg.keyboard.press('Delete'); print('board shortcuts ignored while open (toppers unchanged):',pg.evaluate("__cf.state.levels[0].cells.flat().filter(c=>c.cap).length")==n)
    pg.keyboard.press('Escape'); print('Esc closes:',pg.evaluate("document.getElementById('modal').hidden"),'| focus back on menu button:',pg.evaluate("document.activeElement.id"))
    pg.click('#mb-help'); pg.click('[data-cmd=rules]'); pg.screenshot(path='menu_rules.png'); pg.click('#modal .dclose'); print('X closes:',pg.evaluate("document.getElementById('modal').hidden"))
    # Tab cycles inside dialog
    pg.click('#mb-view'); pg.click('[data-cmd=print]'); 
    for i in range(14): pg.keyboard.press('Tab')
    print('tab stays in dialog:',pg.evaluate("document.getElementById('modal').contains(document.activeElement)"))
    # copy layout + load still work from modal
    pg.click('#copyjson'); print('copy layout fills textarea:',len(pg.input_value('#io'))>50)
    # scrolled page: dialog stays in view
    pg.keyboard.press('Escape'); pg.click('#mb-view'); pg.click('[data-cmd=print]'); pg.evaluate("scrollTo(0,300)"); pg.wait_for_timeout(100); print('dlg rect after scroll 300:',r('#modal .dlg'))
    # phone
    p2=b.new_page(viewport={'width':390,'height':844}); p2.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','map-builder.html'))); p2.evaluate("localStorage.clear()"); p2.reload()
    print('phone: header height',p2.evaluate("document.querySelector('header').getBoundingClientRect().height"),'overflow:',p2.evaluate("document.documentElement.scrollWidth>innerWidth")); p2.click('#mb-view'); p2.click('[data-cmd=print]'); p2.wait_for_timeout(200); print('phone dlg rect',p2.evaluate("(()=>{const e=document.querySelector('#modal .dlg').getBoundingClientRect();return [Math.round(e.x),Math.round(e.y),Math.round(e.width),Math.round(e.height)]})()")); p2.screenshot(path='menu_phone.png')
    b.close()
print('ERRORS',errs)
