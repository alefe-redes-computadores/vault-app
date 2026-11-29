import json, sys, threading
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright, expect

sys.path.insert(0, str(Path.cwd()/'scripts/h01-recovery'))
import qa_h01_recovery as h
q=h.q
q.ROOT=Path('out').resolve()
out=Path('../experience-gold/integration/visual')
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
            rail=page.get_by_role('navigation',name='Ir para uma parte do dia')
            expect(rail).to_be_visible(timeout=30000)
            expect(page.locator('[aria-label="Abrindo o Vault"]')).to_be_hidden(timeout=45000)
            areas=page.get_by_role('region',name='Áreas de Hoje')
            ids=areas.locator(':scope > details[id]').evaluate_all("els=>els.map(e=>e.id.slice(5))")
            assert ids==expected, ids
            buttons=rail.get_by_role('button')
            labels=buttons.evaluate_all("els=>els.map(e=>e.getAttribute('aria-label'))")
            assert labels==['Ir para doses','Ir para agenda','Ir para cuidado','Ir para diário','Ir para brain'], labels
            assert all(buttons.nth(n).bounding_box()['height']>=44 for n in range(5))
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
            page.screenshot(path=str(out/f'hoje-{mode}-{width}.png'))
            for label, key in zip(labels,expected):
                rail.get_by_role('button',name=label,exact=True).click()
                target=page.locator('#hoje-'+key)
                expect(target).to_be_focused()
                assert target.evaluate('e=>e.open')
            expect(page.get_by_role('heading',name='Central de Doses',exact=True)).to_have_count(int(mode=='premium'))
            evidence.append({'mode':mode,'width':width,'order':ids,'tapTargetMin':44,'overflow':False})
            print(f'PASS {mode} {width}: approved order, focus, reveal, no overflow',flush=True)
        ctx.close()
    browser.close()
(out/'concept-matrix.json').write_text(json.dumps(evidence,ensure_ascii=False,indent=2))
