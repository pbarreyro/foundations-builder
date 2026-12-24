import time
from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])  # add executable_path='/path/to/chrome' if needed
    pg=b.new_page(viewport={'width':1300,'height':1000}); pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
    pg.goto('file://'+__import__('os').path.abspath(__import__('os').path.join(__import__('os').path.dirname(__file__),'..','dist','map-builder.html'))); pg.evaluate("localStorage.clear()"); pg.reload()
    print('dims:',pg.inner_text('#dims'),'| targets:',pg.evaluate("document.querySelectorAll('#board .tgt').length"),'| floor widget:',pg.inner_text('#floorw').replace('\n',' | '))
    pg.screenshot(path='g8_empty.png',clip={'x':60,'y':40,'width':1180,'height':900})
    # full floor of risers + toppers + perimeter walls
    pg.evaluate("""()=>{const G=__cf.GRID||8;for(let r=0;r<G;r++)for(let c=0;c<G;c++){__cf.place('riser4',{r,c});__cf.place(((r+c)%3?'cobble0'+(1+(r*3+c)%4):'planks01'),{r,c});}
      for(let i=0;i<G;i++){__cf.place('wall0'+(1+i%5),{r:0,c:i,side:'N'});__cf.place('wall0'+(1+i%5),{r:G-1,c:i,side:'S'});__cf.place('wall03',{r:i,c:0,side:'W'});__cf.place('wall04',{r:i,c:G-1,side:'E'});}}""")
    print('full floor:',pg.inner_text('#floorw').replace('\n',' | '),'| boxes:',pg.evaluate("__cf.boxes().length"),'| svg nodes:',pg.evaluate("document.querySelectorAll('#board *').length"))
    pg.evaluate("__cf.setView(30,40)"); pg.screenshot(path='g8_full_iso.png',clip={'x':60,'y':40,'width':1180,'height':900})
    # render time, idle and with a wall armed (ghost boxes + validity checks)
    def bench(label):
        v=pg.evaluate("()=>{const t=[];for(let i=0;i<30;i++){__cf.setView(20+i*3,30+(i%20));}const s=performance.now();for(let i=0;i<60;i++)__cf.setView(20+i*5,25+(i%25));return (performance.now()-s)/60}")
        print(f'{label}: {v:.1f} ms/frame')
    bench('full floor, nothing armed')
    pg.evaluate("document.querySelector('[data-part=wall02]').click()"); pg.wait_for_timeout(700)
    bench('full floor, wall armed ')
    pg.evaluate("document.querySelector('[data-part=cobble01]').click()"); pg.wait_for_timeout(300)
    bench('full floor, topper armed')
    pg.click('#editok')
    # 2D view
    pg.evaluate("__cf.setMode('2d')"); pg.screenshot(path='g8_full_2d.png',clip={'x':60,'y':40,'width':1180,'height':900})
    v=pg.evaluate("()=>{const s=performance.now();for(let i=0;i<40;i++)__cf.setView(0,35,i*9);return (performance.now()-s)/40}"); print(f'2D full floor: {v:.1f} ms/frame')
    pg.evaluate("__cf.setView(45,35.264,0)")
    # old 3x3 save migrates
    pg.evaluate("""localStorage.setItem('cfmb.v1',JSON.stringify({state:{levels:[{cells:[[{riser:'riser4',cap:null},{riser:null,cap:null},{riser:null,cap:null}],[{riser:null,cap:null},{riser:null,cap:null},{riser:null,cap:null}],[{riser:null,cap:null},{riser:null,cap:null},{riser:null,cap:null}]],walls:{'0,0,N':'wall01'}}]},owned:{}}))"""); pg.reload()
    print('migrated 3x3 save: cells',pg.evaluate("__cf.state.levels[0].cells.length+'x'+__cf.state.levels[0].cells[7].length"),'riser A1:',pg.evaluate("__cf.state.levels[0].cells[0][0].riser"),'wall kept:',pg.evaluate("Object.keys(__cf.state.levels[0].walls)"))
    b.close()
print('ERRORS',errs)
