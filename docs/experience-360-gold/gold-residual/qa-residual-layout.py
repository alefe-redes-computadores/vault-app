import json, sys, threading
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright, expect

sys.path.insert(0, str(Path.cwd()/'scripts/h01-recovery'))
import qa_h01_recovery as h
q=h.q
q.ROOT=Path('out').resolve()
out=Path('../experience-gold/gold-residual/visual')
out.mkdir(parents=True,exist_ok=True)
h.fixtures('2026-11-28')
server=q.ThreadingHTTPServer(('127.0.0.1',8765),h.Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
expected=['doses','agenda','cuidado','diario','brain']
evidence=[]
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/tmp/chromium')
    for mode in ('legacy','premium'):
        h.AUTH_MODE=mode
        ctx=q.new_context(browser,390)
        page=ctx.new_page()
        page.emulate_media(reduced_motion='reduce')
        page.clock.set_fixed_time(datetime(2026,11,28,12,tzinfo=ZoneInfo('America/Sao_Paulo')))
        q.login(page)
        h.seed_device(page)
        for width in (320,390,430):
            page.set_viewport_size({'width':width,'height':844})
            page.goto(q.ORIGIN+'/hoje')
            expect(page.locator('[aria-label="Abrindo o Vault"]')).to_be_hidden(timeout=45000)
            areas=page.get_by_role('region',name='Áreas de Hoje')
            expect(areas).to_be_visible(timeout=30000)
            page.evaluate("Object.keys(sessionStorage).filter(key=>key.startsWith('vault:ui360:r2:hoje-workspace:')).forEach(key=>sessionStorage.removeItem(key))")
            page.reload(wait_until='domcontentloaded')
            expect(areas).to_be_visible(timeout=30000)
            expect(page.locator('[aria-label="Abrindo o Vault"]')).to_be_hidden(timeout=45000)
            rail=page.get_by_role('navigation',name='Ir para uma parte do dia')
            expect(rail).to_be_hidden()
            drawers=areas.locator(':scope > details[id]')
            ids=drawers.evaluate_all("els=>els.map(e=>e.id.slice(5))")
            assert ids==expected, ids
            assert drawers.evaluate_all('els=>els.every(e=>!e.open)')
            assert all(drawers.nth(n).locator('summary').first.bounding_box()['height']>=44 for n in range(5))
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            expect(page.get_by_text('Sua rotina de hoje',exact=True)).to_be_visible()
            expect(page.locator('[data-temporal-authority=today]')).to_contain_text('próximas')
            page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
            last=drawers.last.locator('summary').first.bounding_box()
            shell=page.get_by_role('navigation',name='Navegação principal').bounding_box()
            assert last['y']+last['height']<=shell['y']+1, (last,shell,width)
            page.screenshot(path=str(out/f'hoje-{mode}-{width}.png'))
            first=drawers.first.locator('summary').first
            first.focus()
            page.keyboard.press('Enter')
            expect(rail).to_be_visible()
            assert drawers.first.evaluate('e=>e.open')
            expect(page.get_by_role('heading',name='Central de Doses',exact=True)).to_have_count(int(mode=='premium'))
            for key,label in zip(expected,('doses','agenda','cuidado','diário','brain')):
                rail.get_by_role('button',name='Ir para '+label,exact=True).click()
                target=page.locator('#hoje-'+key)
                expect(target).to_be_focused()
                assert target.evaluate('e=>e.open')
            if mode=='premium':
                button=page.get_by_role('button',name='Registrar dose ocorrida / SOS',exact=True)
                button.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
                button.click(trial=True)
                assert button.bounding_box()['height']>=44
            page.reload(wait_until='domcontentloaded')
            expect(areas).to_be_visible(timeout=30000)
            expect(rail).to_be_visible(timeout=30000)
            assert areas.locator('#hoje-doses').evaluate('e=>e.open')
            evidence.append({'mode':mode,'width':width,'order':ids,'fold':round(last['y']+last['height']),'navTop':shell['y']})
            print(f'PASS {mode} {width}: compact first fold, keyboard, expansion, persistence',flush=True)
        ctx.close()
    browser.close()
(out/'concept-matrix.json').write_text(json.dumps(evidence,ensure_ascii=False,indent=2))
