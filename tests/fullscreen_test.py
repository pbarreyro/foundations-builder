"""Full screen: the button, F and Esc, the exit button while scrolled, and the "fill" fallback for apps that refuse full screen."""
import pathlib,sys
from playwright.sync_api import sync_playwright
URL=(pathlib.Path(__file__).resolve().parent.parent/'dist/map-builder.html').as_uri()
errs=[]
def ok(name,cond):
    print(('PASS ' if cond else 'FAIL ')+name)
    if not cond: errs.append(name)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for w,h,denied in((1280,800,False),(390,760,False),(390,760,True),(760,390,True)):
        pg=b.new_page(viewport={'width':w,'height':h});pg.on('pageerror',lambda e:errs.append(str(e)))
        if denied: pg.add_init_script("Object.defineProperty(Document.prototype,'fullscreenEnabled',{get:()=>false})")
        pg.goto(URL);tag=f'{w}x{h}'+(' refused' if denied else '')+': '
        real=lambda:pg.evaluate('!!document.fullscreenElement')
        on=lambda:pg.wait_for_timeout(300) or pg.get_attribute('#fsb','aria-label')=='Exit full screen'
        ok(tag+'starts off',not on() and not real())
        tall=pg.evaluate("document.querySelector('#board').getBoundingClientRect().height")
        pg.click('#fsb');ok(tag+'button turns it on',on() and real()!=denied)
        ok(tag+'board is not smaller',pg.evaluate("document.querySelector('#board').getBoundingClientRect().height")>=tall-1)
        ok(tag+'no sideways scroll',pg.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        ok(tag+'says why when refused',bool(pg.inner_text('#fsnote'))==denied)
        pg.evaluate('scrollTo(0,600)');pg.click('#fsb',timeout=2000);ok(tag+'exit works while scrolled',not on() and not real())
        ok(tag+'header is back',pg.is_visible('header'))
        pg.keyboard.press('f');ok(tag+'F turns it on',on())
        pg.evaluate("document.querySelector('#settingsbtn').click()");pg.keyboard.press('Escape')
        ok(tag+'Esc closes a window first',on() and pg.is_hidden('#modal'))
        pg.keyboard.press('Escape');ok(tag+'Esc then leaves',not on() and not real())
        pg.evaluate("document.querySelector('#palette-card input').focus()");pg.keyboard.press('f');ok(tag+'F in the search box only types',not on())
        pg.close()
    b.close()
print('ERRORS:',errs);sys.exit(bool(errs))
