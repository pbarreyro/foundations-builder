from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])  # add executable_path='/path/to/chrome' if needed
    pg=b.new_page(viewport={'width':1300,'height':900}); pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','map-builder.html'))); pg.evaluate("localStorage.clear()"); pg.reload()
    txt=lambda:pg.inner_text('#floorw').replace('\n',' | ')
    print('empty    :',txt(), '| in stage:',pg.evaluate("document.getElementById('stage').contains(document.getElementById('floorw'))"), '| old card gone:',pg.evaluate("!document.getElementById('floor')"))
    print('style    :',pg.evaluate("(()=>{const s=getComputedStyle(document.getElementById('floorw'));return [s.position,s.backgroundColor,s.backdropFilter]})()"))
    pg.evaluate("for(let r=0;r<8;r++)for(let c=0;c<8;c++)if(r<7||c<4)__cf.place('riser4',{r,c})"); 
    pg.evaluate("for(let r=0;r<5;r++)__cf.place('cobble01',{r,c:0})")
    print('partial  :',txt()); pg.screenshot(path='fw_partial.png',clip={'x':100,'y':40,'width':1100,'height':700})
    pg.evaluate("for(let r=0;r<8;r++)for(let c=0;c<8;c++){__cf.place('riser4',{r,c});__cf.place('planks01',{r,c});}")
    print('complete :',txt()); pg.screenshot(path='fw_done.png',clip={'x':100,'y':40,'width':1100,'height':700})
    # widget must not block placing/dragging on the board beneath
    r=pg.evaluate("(()=>{const w=document.getElementById('floorw').getBoundingClientRect();return [w.x,w.y,w.width,w.height]})()"); print('widget rect',[round(v) for v in r])
    # palette / bom / inspector thumbs
    print('palette thumbs:',pg.evaluate("document.querySelectorAll('#palette .part svg').length"),'parts:',pg.evaluate("document.querySelectorAll('#palette .part').length"),'| bom thumbs:',pg.evaluate("document.querySelectorAll('#bom td svg').length"))
    pg.screenshot(path='fw_full.png',full_page=True)
    pg2=b.new_page(viewport={'width':390,'height':844}); pg2.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','map-builder.html'))); pg2.evaluate("localStorage.clear()"); pg2.reload()
    print('phone overflow:',pg2.evaluate("document.documentElement.scrollWidth>innerWidth"), pg2.evaluate("(()=>{const w=document.getElementById('floorw').getBoundingClientRect();return [Math.round(w.x),Math.round(w.y),Math.round(w.width),Math.round(w.height)]})()")); pg2.screenshot(path='fw_phone.png',clip={'x':0,'y':0,'width':390,'height':620})
    b.close()
print('ERRORS',errs)
