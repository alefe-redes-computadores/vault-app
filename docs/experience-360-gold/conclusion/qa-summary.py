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
    summary=page.get_by_role('button',name=re.compile(r'^Revisar \d+ doses antes de registrar$'))
    central=page.get_by_role('button',name='Revisar 2 de 2 doses')
    if not valid_cycle:
        expect(summary).to_have_count(0)
        expect(central).to_have_count(0)
        card=page.locator('.vault-dose-card').filter(has_text='Medicamento A')
        expect(card).to_contain_text('Estoque não comprovado')
        expect(card.get_by_role('button',name=re.compile('Conferir dose de'))).to_be_enabled()
        print('PASS summary and Central suppress batch without a recorded stock cycle',flush=True)
    else:
        expect(central).to_be_visible()
        expect(summary).to_have_accessible_name('Revisar 2 doses antes de registrar')
        summary.click()
        dialog=page.get_by_role('dialog',name='Revisar doses selecionadas')
        expect(dialog.get_by_text('2 elegíveis para conferência, 0 excluídas',exact=False)).to_be_visible()
        page.screenshot(path=str(out/'SUMMARY-REVIEW.png'))
        print('PASS summary and Central agree on two actionable doses',flush=True)
        save=dialog.get_by_role('button',name='Tomei nos horários previstos')
        expect(save).to_be_disabled()
        for item in ('Medicamento A','Medicamento B'):
            row=dialog.locator('section').filter(has=page.get_by_text(item,exact=True))
            row.get_by_label('Quantidade realmente administrada').fill('1')
            row.get_by_role('button',name='comprimido',exact=True).click()
        expect(save).to_be_enabled()
        save.click()
        result=page.get_by_role('dialog',name='Resultado da revisão')
        expect(result).to_be_visible(timeout=30000)
        page.screenshot(path=str(out/'SUMMARY-RESULT.png'))
        actual=result.inner_text()
        print(actual,flush=True)
        expect(result.get_by_text(re.compile('Registro local confirmado'))).to_have_count(2)
        expect(result.get_by_text(re.compile('movimentação registrada'))).to_have_count(2)
        expected_ids=[fixtures[key]['id'] for key in ('normal','review')]
        facts=page.evaluate('''async ids=>{
            if (location.origin!=='http://127.0.0.1:8765') throw Error('Local fixture required');
            const db=await new Promise((resolve,reject)=>{
                const r=indexedDB.open('vault-db'); r.onsuccess=()=>resolve(r.result); r.onerror=()=>reject(r.error);
            });
            try {
                const tx=db.transaction('doseLogs','readonly');
                const rows=await new Promise((resolve,reject)=>{
                    const r=tx.objectStore('doseLogs').getAll(); r.onsuccess=()=>resolve(r.result); r.onerror=()=>reject(r.error);
                });
                return rows.filter(r=>ids.includes(r.medicamento_id)).map(r=>({
                    medication:r.medicamento_id, owner:r.user_id, person:r.person_id,
                    day:r.data, hour:r.horario, quantity:r.quantidade, unit:r.unidade_dose,
                    taken:Boolean(r.tomado_em), stock:r.estoque_movimento?.state,
                }));
            } finally {db.close();}
        }''',expected_ids)
        assert len(facts)==2 and {r['medication'] for r in facts}==set(expected_ids), facts
        assert all(r['owner']==q.USER and r['person']==q.PERSON_A and r['day']=='2026-11-28' and
                   r['hour'][:5]=='08:00' and r['quantity']==1 and r['unit']=='tablet' and r['taken'] and
                   r['stock']=='applied' for r in facts), facts
        print('PASS IndexedDB readback: exactly two scoped facts with unit and stock movements',flush=True)
    browser.close()
