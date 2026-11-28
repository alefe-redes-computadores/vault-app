import json, os, re, sys, threading
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright, expect

sys.path.insert(0,str(Path.cwd()/'scripts/h01-recovery'))
import qa_h01_recovery as h

q=h.q
out=Path(os.environ.get('VAULT_QA_OUT','../experience-gold/closure'))
out.mkdir(parents=True,exist_ok=True)
q.ROOT=Path('out').resolve()
fixtures=h.fixtures('2026-11-28')
name='QAMedicamentoSintetico' * 5
concentration='125microgramasPorMililitro' * 3
fixtures['long'].update(nome=name,dosagem=concentration,estoque_horarios=['09:00','18:00'])
fixtures['normal'].update(nome='Medicamento A',dosagem='10 mg',estoque_horarios=['08:00'])
fixtures['review'].update(nome='Medicamento B',dosagem='20 mg',estoque_horarios=['08:00'])
valid_cycle=os.environ.get('VAULT_QA_COUNTED')=='1'
if valid_cycle:
    fixtures['normal']['estoque_ciclo_id']='75000000-0000-4000-8000-000000000001'
    fixtures['review']['estoque_ciclo_id']='75000000-0000-4000-8000-000000000002'
h.AUTH_MODE='premium'
server=q.ThreadingHTTPServer(('127.0.0.1',8765),h.Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
results=[]

def run(label, check):
    try:
        results.append({'check':label,'result':'PASS','measurements':check()})
    except Exception as ex:
        results.append({'check':label,'result':'FAIL','error':str(ex)})
    (out/'VAULT-GOLD-CHROMIUM.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
    print(label,results[-1]['result'],flush=True)

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/tmp/chromium')
    ctx=browser.new_context(viewport={'width':390,'height':844},timezone_id='America/Sao_Paulo',locale='pt-BR',accept_downloads=True)
    ctx.route('**/*',lambda route: route.continue_() if route.request.url.startswith(q.ORIGIN+'/') else route.abort())
    page=ctx.new_page()
    page.emulate_media(reduced_motion='reduce')
    page.clock.set_fixed_time(datetime(2026,11,28,12,tzinfo=ZoneInfo('America/Sao_Paulo')))
    q.login(page)
    h.seed_device(page)
    page.goto(q.ORIGIN+'/hoje')
    page.get_by_role('button',name='Ir para doses',exact=True).click(timeout=20000)
    heading=page.get_by_role('heading',name='Central de Doses',exact=True)
    expect(heading).to_be_visible(timeout=20000)
    filt=page.get_by_role('group',name='Filtrar doses')

    filt.get_by_role('button',name='Pendentes').click()
    page.get_by_role('button',name='Revisar 2 de 2 doses').click()
    expect(page.get_by_text('Revisar doses selecionadas',exact=True)).to_be_visible()
    summary='2 elegíveis para conferência, 0 excluídas' if valid_cycle else '0 elegíveis para conferência, 2 excluídas'
    expect(page.get_by_text(summary,exact=False)).to_be_visible()
    confirm=page.get_by_role('button',name='Tomei nos horários previstos')
    if not valid_cycle:
        expect(confirm).to_be_disabled()
    else:
        expect(confirm).to_be_visible()
    screenshot='CENTRAL-REVISAO-CICLO-COMPROVADO.png' if valid_cycle else 'CENTRAL-REVISAO-COLETIVA-390.png'
    page.screenshot(path=str(out/screenshot))
    print(f'PASS: {summary}; sem confirmar registros.')
    browser.close()
