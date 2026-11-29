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
fixtures['zero']['estoque_horarios']=['08:00']
fixtures['zero']['estoque_quantidade']=0
fixtures['sos']['estoque_horarios']=[]
q.TABLES['doseLogs'].append({
    'id': '75000000-0000-4000-8000-000000000003',
    'user_id': q.USER, 'person_id': q.PERSON_A, 'medicamento_id': fixtures['sos']['id'],
    'data': '2026-11-27', 'horario': '11:15', 'tomado_em': '2026-11-27T14:15:00Z',
    'quantidade': 1, 'dose_kind': 'sos', 'unidade_dose': 'tablet', 'fonte_unidade': 'declared',
    'created_at': '2026-11-28T13:10:00Z', 'updated_at': '2026-11-28T13:10:00Z', 'synced': True,
})
valid_cycle=os.environ.get('VAULT_QA_COUNTED')=='1'
if valid_cycle:
    fixtures['normal']['estoque_ciclo_id']='75000000-0000-4000-8000-000000000001'
    fixtures['review']['estoque_ciclo_id']='75000000-0000-4000-8000-000000000002'
h.AUTH_MODE='premium'
server=q.ThreadingHTTPServer(('127.0.0.1',8765),h.Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/tmp/chromium')
    ctx=browser.new_context(viewport={'width':int(os.environ.get("VAULT_QA_WIDTH","390")),'height':844},timezone_id='America/Sao_Paulo',locale='pt-BR',accept_downloads=True)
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





    central=heading.locator('xpath=ancestor::section[1]')
    filt.get_by_role('button',name='Histórico',exact=True).click()
    central.get_by_role('button',name='7 dias',exact=True).click()
    sos=central.locator('.vault-dose-card').filter(has_text=fixtures['sos']['nome'])
    expect(sos).to_contain_text('Registro em outro dia')
    expect(sos).to_contain_text('Tomada registrada')
    central.get_by_role('button',name=re.compile('Todos os medicamentos')).click()
    filter_dialog=page.get_by_role('dialog',name='Filtrar histórico')
    filter_dialog.get_by_role('button',name='SOS',exact=True).click()
    filter_dialog.get_by_role('button',name='Ver histórico filtrado',exact=True).click()
    expect(central.locator('.vault-dose-card')).to_have_count(1)
    expect(sos).to_contain_text('Registro em outro dia')
    expect(central.get_by_role('button',name=re.compile(r'Revisar \d+ de'))).to_have_count(0)
    page.screenshot(path=str(out/'sos-retroativo.png'))
    print('PASS retroactive SOS retains origin and historical filter without joining a batch',flush=True)
    browser.close()
