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
    collective=page.get_by_role('button',name='Revisar 2 de 2 doses')
    if valid_cycle:
        collective.click()
        expect(page.get_by_text('2 elegíveis para conferência, 0 excluídas',exact=False)).to_be_visible()
        page.screenshot(path=str(out/'REVIEW-COUNTED.png'))
        viewport=page.evaluate("""() => {
            const viewport=window.visualViewport;
            Object.defineProperty(viewport,'height',{configurable:true,value:470});
            viewport.dispatchEvent(new Event('resize'));
            return 470;
        }""")
        layer=page.locator('.vault-modal-layer').last
        expect(layer).to_have_attribute('data-keyboard-open','true')
        page.wait_for_function("limit=>document.querySelector('.vault-modal-layer[data-keyboard-open=true] [role=dialog]')?.getBoundingClientRect().height<=limit+1",arg=viewport)
        page.screenshot(path=str(out/'REVIEW-KEYBOARD-SIMULATED.png'))
        page.evaluate("delete window.visualViewport.height;window.visualViewport.dispatchEvent(new Event('resize'))")
        page.get_by_role('button',name='Fechar',exact=True).last.click()
        print('PASS sheet reflows with simulated keyboard height',flush=True)
    else:
        expect(collective).to_have_count(0)
        card=page.locator('.vault-dose-card').filter(has_text='Medicamento A')
        expect(card).to_contain_text('Estoque não comprovado')
        expect(card.get_by_role('button',name=re.compile('Conferir dose de'))).to_be_enabled()
        page.screenshot(path=str(out/'REVIEW-UNKNOWN.png'))
    print(f'PASS collective cutoff counted={valid_cycle}',flush=True)
    for area in ('doses','brain','agenda','cuidado','diário'):
        target_id='hoje-'+('diario' if area=='diário' else area)
        rail=page.get_by_role('button',name='Ir para '+area,exact=True)
        rail.click()
        target=page.locator('#'+target_id)
        expect(target).to_be_focused()
        assert target.evaluate('e=>e.open')
        assert target.locator('summary').first.inner_text().strip()
        page.screenshot(path=str(out/(target_id+'.png')))
    print('PASS five areas open and receive focus',flush=True)
    date=page.get_by_role('button',name='Escolher data da linha do tempo')
    today=date.inner_text()
    page.get_by_role('button',name='Dia anterior',exact=True).click()
    expect(date).not_to_have_text(today)
    expect(page.get_by_role('button',name='Ir para doses',exact=True)).to_be_visible()
    page.get_by_role('button',name='Próximo dia',exact=True).click()
    expect(date).to_have_text(today)
    print('PASS previous/next day restores active date',flush=True)
    page.get_by_role('button',name='Ir para doses',exact=True).click()
    cta=page.get_by_role('button',name='Registrar dose ocorrida / SOS',exact=True)
    cta.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
    cta.click(trial=True)
    assert cta.bounding_box()['height']>=44
    print('PASS final Premium CTA can receive pointer input',flush=True)
    page.get_by_role('button',name='Ir para cuidado',exact=True).click()
    context_panel=page.get_by_text('Contexto do cuidado',exact=True).locator('xpath=ancestor::details[1]')
    context_panel.locator('summary').first.click()
    active=context_panel.get_by_role('list',name='Contextos atuais e previstos')
    expect(active).to_be_visible()
    evidence=active.inner_text()
    assert evidence.strip()
    page.evaluate("async()=>{await navigator.serviceWorker.register('/sw.js');await navigator.serviceWorker.ready}")
    page.wait_for_function('Boolean(navigator.serviceWorker.controller)', timeout=15000)
    page.reload(wait_until='domcontentloaded')
    expect(page.get_by_role('heading',name='Hoje',exact=True)).to_be_visible(timeout=20000)
    ctx.set_offline(True)

    page.reload(wait_until='domcontentloaded',timeout=20000)
    expect(page.get_by_role('heading',name='Hoje',exact=True)).to_be_visible(timeout=20000)
    page.get_by_role('button',name='Ir para cuidado',exact=True).click()
    context_panel=page.get_by_text('Contexto do cuidado',exact=True).locator('xpath=ancestor::details[1]')
    expect(context_panel).to_be_visible()
    context_panel.locator('summary').first.click()
    expect(context_panel.get_by_role('list',name='Contextos atuais e previstos')).to_be_visible()
    print('PASS authenticated Hoje reopened offline with cached shell and owner context',flush=True)
    browser.close()
