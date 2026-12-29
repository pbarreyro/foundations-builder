"""Inventory > Paste counts: reads the print tracker's table however it was copied, shows the changes, and saves only on Replace."""
import json, os
from playwright.sync_api import sync_playwright
URL='file://'+os.path.abspath(os.path.join(os.path.dirname(__file__),'..','dist','map-builder.html'))
errs=[]
def ok(name,cond,info=''):
    print(('ok   ' if cond else 'FAIL ')+name,info)
    if not cond: errs.append(name)
ROWS=[('4 Way Riser 6x6','Core, Core 2','12'),('Board Level Riser','Core 2',''),('6″ Topper 01','Core','2'),('6″ Retaining Wall','Core','4'),
      ('6″ Retaining Wall 01','Core 2',''),('Street Topper T','Core 2','3'),('Street Topper T Single Footpath','Core Expansion','1'),
      ('6″ Stairs','Core','0'),('openLOCK Clip','Core, Core 2','1,200'),('Stairs Riser','Core Expansion','1'),('Pillar Cap 01','Bridge Expansion','')]
HEAD=('Part','Kit','Printed')
WANT={'riser4':12,'cf1Top01':2,'wallCF1':4,'streetT':3,'pathT':1,'wallStairsCF1':0,'clip':1200}
FORMS={'tabs':'\n'.join('\t'.join(r) for r in (HEAD,)+tuple(ROWS)),
       'pipes':'\n'.join('| '+' | '.join(r)+' |' for r in (HEAD,('---',)*3)+tuple(ROWS)),
       'one cell per line':'\n'.join('\n'.join(r) for r in (HEAD,)+tuple(ROWS)),
       'one cell per line, no blanks':'\n\n'.join(c for r in (HEAD,)+tuple(ROWS) for c in r if c),
       'spaces':'\n'.join(' '.join(r).strip() for r in (HEAD,)+tuple(ROWS))}
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    pg=b.new_page(viewport={'width':1300,'height':900}); pg.on('pageerror',lambda e:errs.append(str(e)))
    owned=lambda:pg.evaluate("(JSON.parse(localStorage.getItem('cfmb.v1'))||{}).owned||{}")
    pg.goto(URL)
    for name,text in FORMS.items():
        pg.evaluate("localStorage.clear()"); pg.reload(); pg.click('#mb-view'); pg.click('[data-cmd=inventory]')
        pg.fill('#inv-riserBoard','5'); pg.fill('#inv-wallStairsCF1','6'); pg.fill('#inv-cf1Top01','2'); before=owned()
        pg.click('#invpaste'); pg.fill('#invtext',text); info=pg.inner_text('#invdiff')
        ok(name+': nothing saved before Replace',owned()==before)
        ok(name+': lists only real changes',pg.locator('#invdiff li').count()==6 and '6 → 0' in info and 'Topper 01' not in info,info)
        ok(name+': names the part it skips','skipped: Stairs Riser' in info and 'Pillar' not in info)
        pg.click('#invapply'); got=owned()
        ok(name+': counts replaced, empty cells kept',got=={**WANT,'riserBoard':5},got)
        ok(name+': panel closes, list shows them',pg.is_hidden('#invload') and pg.input_value('#inv-riser4')=='12')
    pg.click('#invpaste'); pg.fill('#invtext',FORMS['tabs']); ok('same table again changes nothing',pg.is_disabled('#invapply') and 'already has' in pg.inner_text('#invdiff'))
    pg.fill('#inv-riser4','1'); ok('preview follows a count typed below it','1 → 12' in pg.inner_text('#invdiff'))
    b4=owned(); pg.click('#invcancel'); ok('cancel changes nothing',owned()==b4 and pg.is_hidden('#invload'))
    pg.click('#invpaste'); pg.fill('#invtext','Booster Ring\tCore 2\tlots\nBlank Topper\tCore Expansion\t-3\nPlanks Topper 01\tCore 2\t99999'); t=pg.inner_text('#invdiff')
    ok('unreadable counts are left alone','left alone: Booster Ring, Blank Topper' in t and '0 → 9999' in t,t)
    pg.fill('#invtext','<img src=x onerror=alert(1)>\tCore\t2'); ok('pasted markup stays text',pg.locator('#invdiff img').count()==0 and '<img' in pg.inner_text('#invdiff'))
    pg.fill('#invtext','hello'); ok('no counts found','No counts or print times found' in pg.inner_text('#invdiff') and pg.is_disabled('#invapply'))
    # print times: a fourth column, read in every form; they fill the totals in the print list
    TIMED=[(*x,t) for x,t in zip(ROWS,('02:10:05','00:30:00')+('00:00:00',)*7+('09:00:00','00:00:00'))]; TH=HEAD+('Print time',)
    for name,text in {'tabs':'\n'.join('\t'.join(x) for x in [TH]+TIMED),'pipes':'\n'.join('| '+' | '.join(x)+' |' for x in [TH,('---',)*4]+TIMED),
                      'one cell per line':'\n'.join('\n'.join(x) for x in [TH]+TIMED),'spaces':'\n'.join(' '.join(c for c in x if c) for x in [TH]+TIMED)}.items():
        pg.evaluate("localStorage.clear()"); pg.reload(); pg.click('#mb-view'); pg.click('[data-cmd=inventory]'); pg.fill('#inv-riserBoard','5'); pg.click('#invpaste'); pg.fill('#invtext',text); info=pg.inner_text('#invdiff')
        ok('times, '+name+': preview','6 counts and 2 print times will change' in info and '00:00:00 → 02:10:05' in info and 'skipped: Stairs Riser' in info,info)
        pg.click('#invapply'); d=pg.evaluate("JSON.parse(localStorage.getItem('cfmb.v1'))")
        ok('times, '+name+': saved',d['times']=={'riser4':7805,'riserBoard':1800} and d['owned']=={**{k:v for k,v in WANT.items() if v},'riserBoard':5},d['times'])
    pg.evaluate("()=>{const d=JSON.parse(localStorage.getItem('cfmb.v1'));d.owned={riser4:1};d.state.levels[0].cells[0][0].riser='riser4';d.state.levels[0].cells[0][2].riser='riser4';d.state.levels[0].cells[0][4].riser='riser4';d.state.levels[0].cells[4][4].riser='riserRound';localStorage.setItem('cfmb.v1',JSON.stringify(d))}"); pg.reload(); pg.click('#mb-view'); pg.click('[data-cmd=print]')
    ok('total for the map and for what is left',pg.inner_text('#timeall')=='06:30:15' and pg.inner_text('#timeleft')=='04:20:10',(pg.inner_text('#timeall'),pg.inner_text('#timeleft')))
    ok('time under the part, and a note for parts without one','02:10:05 each' in pg.inner_text('#bom') and '1 kind of part' in pg.inner_text('#notime')); pg.screenshot(path='print_time.png')
    pg.fill('#own-riser4','3'); ok('left to print follows Own',pg.inner_text('#timeleft')=='00:00:00' and pg.inner_text('#timeall')=='06:30:15')
    pg.keyboard.press('Escape'); pg.click('#mb-view'); pg.click('[data-cmd=inventory]'); pg.click('#invpaste'); pg.fill('#invtext','4 Way Riser 6x6\tCore\t\t00:00:00'); pg.click('#invapply'); ok('a time can go back to zero','riser4' not in pg.evaluate("JSON.parse(localStorage.getItem('cfmb.v1')).times")); pg.click('#invpaste')
    names=pg.evaluate("[...document.querySelectorAll('#inventory .inv')].map(e=>[e.querySelector('.nm').firstChild.textContent])")
    for sep in ('\t',' '):
        pg.fill('#invtext','\n'.join(sep.join((n[0],'7')) for n in names)); ok('every inventory name is read',pg.locator('#invdiff li').count()==len(names)==61)
    for w in (390,360):
        cx=b.new_context(viewport={'width':w,'height':780},has_touch=True,is_mobile=True); q=cx.new_page(); q.goto(URL); q.click('#mb-view'); q.click('[data-cmd=inventory]'); q.click('#invpaste'); q.fill('#invtext',FORMS['tabs'])
        m=q.evaluate("()=>{const d=document.querySelector('.dbody'),r=document.getElementById('invapply').getBoundingClientRect();return [document.documentElement.scrollWidth<=innerWidth,d.scrollWidth<=d.clientWidth+1,r.right<=innerWidth]}")
        ok(f'fits {w}px',all(m),m); q.screenshot(path=f'paste_{w}.png'); cx.close()
    b.close()
print('ERRORS:',errs)
raise SystemExit(1 if errs else 0)
