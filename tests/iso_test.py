from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])  # add executable_path='/path/to/chrome' if Playwright's own browser isn't installed
    pg=b.new_page(viewport={'width':1400,'height':900})
    pg.on('pageerror',lambda e:errs.append(str(e)))
    pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','map-builder.html')))
    # build layout through the page's hook (same engine path the UI uses)
    pg.evaluate("""()=>{
      const P=(id,r,c,side)=>__cf.place(id,{r,c,side});
      for(let r=0;r<3;r++)for(let c=0;c<3;c++)P(r==1&&c==1?'riserBoard':'riser4',r,c);
      const tops={'0,0':'cobble01','0,1':'streetS01','0,2':'streetCorner','1,0':'streetS02','1,1':'streetX','1,2':'planks01','2,0':'cobbleStar','2,1':'streetT','2,2':'cobble03'};
      for(const k in tops){const [r,c]=k.split(',').map(Number);P(tops[k],r,c);}
      P('wall01',0,0,'N');P('wall02',0,1,'N');P('wall06',0,2,'N');P('wall03',0,2,'E');P('wall04',1,2,'E');
      P('wallStair',2,2,'E');P('wall05',2,2,'S');P('wallDrain',2,1,'S');P('wallCF1',2,0,'S');P('wallTrans',2,0,'W');P('wallStairsCF1',1,0,'W');P('wall01',0,0,'W');
    }""")
    for k in range(4):
        pg.evaluate("__cf.setView(%d,35.264)"%(45+90*k))
        pg.locator('#board').screenshot(path=f'iso_v{k}.png')  # writes to the current folder
    # timing: 50 full renders
    t=pg.evaluate("()=>{const t0=performance.now();for(let i=0;i<50;i++)__cf.render();return (performance.now()-t0)/50}")
    print('avg renderBoard ms:',round(t,2))
    n=pg.evaluate("document.querySelectorAll('#board *').length"); print('svg nodes:',n)
    b.close()
print('ERRORS:',errs)
