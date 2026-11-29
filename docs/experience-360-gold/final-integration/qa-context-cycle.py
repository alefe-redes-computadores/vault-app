import sys, threading
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright, expect

sys.path.insert(0,str(Path.cwd()/'scripts/h01-recovery'))
import qa_h01_recovery as h
q=h.q
q.ROOT=Path('out').resolve()
h.fixtures('2026-11-28')
h.AUTH_MODE='premium'
own={'user_id':q.USER,'person_id':q.PERSON_A,'created_at':q.NOW,'updated_at':q.NOW,'synced':True}
q.TABLES['consultas']=[
    dict(own,id='76000000-0000-4000-8000-000000000001',data='2026-11-28',status='agendada',especialidade='QA Consulta Alfa',horario='14:00'),
    dict(own,id='76000000-0000-4000-8000-000000000002',person_id=q.PERSON_B,data='2026-11-28',status='agendada',especialidade='QA Consulta Beta',horario='15:00'),
]
q.TABLES['exames']=[
    dict(own,id='76000000-0000-4000-8000-000000000003',data='2026-11-29',nome='QA Exame Alfa'),
]
server=q.ThreadingHTTPServer(('127.0.0.1',8765),h.Server)
threading.Thread(target=server.serve_forever,daemon=True).start()

def panel(page):
    page.get_by_role('button',name='Ir para cuidado',exact=True).click()
    context=page.get_by_text('Contexto do cuidado',exact=True).locator('xpath=ancestor::details[1]')
    if not context.evaluate('e=>e.open'): context.locator('summary').first.click()
    context.locator('details').evaluate_all("els=>els.forEach(e=>e.open=true)")
    return context

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/tmp/chromium')
    for profile,own_name,foreign_name in [(q.NAME_A,'QA Consulta Alfa','QA Consulta Beta'),(q.NAME_B,'QA Consulta Beta','QA Consulta Alfa')]:
        ctx=q.new_context(browser,390)
        page=ctx.new_page()
        page.emulate_media(reduced_motion='reduce')
        page.clock.set_fixed_time(datetime(2026,11,28,12,tzinfo=ZoneInfo('America/Sao_Paulo')))
        q.login(page,profile=profile)
        h.seed_device(page)
        page.goto(q.ORIGIN+'/hoje')
        context=panel(page)
        expect(context.get_by_text(own_name,exact=True)).to_be_visible(timeout=15000)
        expect(context.get_by_text(foreign_name,exact=True)).to_have_count(0)
        expect(context.get_by_text('QA Exame Alfa',exact=True)).to_have_count(0)
        if profile==q.NAME_A:
            page.get_by_role('button',name='Próximo dia',exact=True).click()
            context=panel(page)
            expect(context.get_by_text('QA Exame Alfa',exact=True)).to_be_visible(timeout=15000)
            expect(context.get_by_text(own_name,exact=True)).to_have_count(0)
        print('PASS scope and selected-day context for',profile,flush=True)
        ctx.close()
    browser.close()
