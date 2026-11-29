#!/usr/bin/env python3
"""R14 exact product export, real clock: directed read-only M01/M07/M13 journey.
Synthetic account/person, isolated loopback. Not PostgreSQL, native or actual clinical write proof."""
import argparse, copy, json, re, threading, traceback
from pathlib import Path
from datetime import datetime, date, timedelta
from zoneinfo import ZoneInfo
from urllib.parse import urlencode, urlsplit, parse_qs
from playwright.sync_api import sync_playwright, expect
import qa_h01_recovery as x
import qa_medication_experience_360 as medqa
q=x.q
DAY=medqa.DAY
# Keep relative fixture dates while using real browser timers and animation.
LOCAL_ZONE=ZoneInfo('America/Sao_Paulo')
REAL_DAY=datetime.now(LOCAL_ZONE).date()
DELTA=REAL_DAY-date.fromisoformat(DAY)
DATE_TOKEN=re.compile(r'(?<!\d)\d{4}-\d{2}-\d{2}(?!\d)')
def shift_day(value):
    return (date.fromisoformat(value)+DELTA).isoformat()
def shown_day(value):
    return date.fromisoformat(shift_day(value)).strftime('%d/%m/%Y')
def shift_fixture_dates(obj,seen):
    if isinstance(obj,(dict,list)):
        if id(obj) in seen:return obj
        seen.add(id(obj))
        if isinstance(obj,dict):
            for k,v in obj.items():obj[k]=shift_fixture_dates(v,seen)
        else:
            for i,v in enumerate(obj):obj[i]=shift_fixture_dates(v,seen)
        return obj
    if isinstance(obj,str):
        return DATE_TOKEN.sub(lambda m:shift_day(m.group()),obj)
    return obj
def wait_ready(p):
    q.wait_nav(p)
    expect(p.locator('[role="status"][aria-label="Abrindo o Vault"]')).to_have_count(0,timeout=30000)
    x.require(p.evaluate("new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())")==REAL_DAY.isoformat(),'real date drift or incorrect local timezone')
def checkpoint(out,key,stages,name):
    stages.append(name)
    (out/(key+'-checkpoints.json')).write_text(json.dumps(stages,indent=2))
    print('MED360 CHECKPOINT',key,name,flush=True)
def card(p,row):
    # Unlike historical helper, never truncate locator to the first match.
    return p.locator('article[data-vault-medication-flow="true"]').filter(has=p.get_by_role('button',name=re.compile(r'^Abrir (?:Gaveta 360|Gaveta de medicamentos) de '+re.escape(row['nome'])+r'$')))
def fixture():
    rows=medqa.fixture()
    a=rows['normal']; a['tipo_aquisicao']='sus'
    b=next(m for m in q.TABLES['medicamentos'] if m['person_id']==q.PERSON_B)
    def own(id,pid=q.PERSON_A):
        return dict(id=id,user_id=q.USER,person_id=pid,created_at=q.NOW,updated_at=q.NOW,synced=True)
    def process(n,title,pid):
        return dict(own(x.h.uid(8,n),pid),titulo=title,origem='municipal',status='ativo',farmacia_id=None,medico_id=None,local_id=None,protocolo=None,renovacao_meses=3,antecedencia_dias=15,receita_cada_retirada=False,observacoes=None)
    sa=process(210,'QA FORNECIMENTO ALFA',q.PERSON_A);sb=process(211,'QA FORNECIMENTO BETA',q.PERSON_B)
    def cycle(n,p,status,start,end):
        return dict(own(x.h.uid(8,n),p['person_id']),processo_id=p['id'],motivo='renovacao',status=status,inicio=start,fim=end,protocolado_em=None,autorizado_em=None,observacoes=None)
    c0=cycle(220,sa,'autorizado','2026-11-01','2026-12-01')
    c1=cycle(221,sa,'preparando',None,None);cb=cycle(222,sb,'preparando',None,None)
    def item(n,p,c,m):
        return dict(own(x.h.uid(8,n),p['person_id']),processo_id=p['id'],ciclo_id=c['id'],medicamento_id=m['id'],dosagem=m['dosagem'],quantidade_mensal=30)
    def withdrawal(n,m,date,status,p=None,c=None):
        return dict(own(x.h.uid(8,n),m['person_id']),medicamento_id=m['id'],medicamento_nome=m['nome'],medicamento_dosagem=m['dosagem'],data=date,tipo='sus',status=status,quantidade_prevista=30,quantidade_retirada=30 if status=='realizada' else None,fornecimento_id=p['id'] if p else None,fornecimento_ciclo_id=c['id'] if c else None)
    realized=withdrawal(230,a,'2026-11-10','realizada',sa,c0)
    scheduled=withdrawal(231,a,'2026-12-01','agendada',sa,c0)
    unlinked=withdrawal(232,a,'2026-11-12','realizada')
    foreign=withdrawal(233,b,'2026-11-13','realizada',sb,cb)
    q.TABLES.update(fornecimentos=[sa,sb],fornecimento_ciclos=[c0,c1,cb],fornecimento_itens=[item(240,sa,c0,a),item(241,sa,c1,a),item(242,sb,cb,b)],fornecimento_documentos=[],retiradas=[realized,scheduled,unlinked,foreign])
    return rows,dict(sa=sa,sb=sb,c0=c0,c1=c1,cb=cb,scheduled=scheduled,unlinked=unlinked,b=b)
def seed_supply(p):
    payload={k:q.TABLES[k] for k in ('fornecimentos','fornecimento_ciclos','fornecimento_itens','fornecimento_documentos','retiradas')}
    result=p.evaluate("""async rows=>{if(location.origin!=='http://127.0.0.1:8765')throw Error('non-lab');const db=await new Promise((res,rej)=>{const r=indexedDB.open('vault-db');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});try{const stores=Object.keys(rows);if(stores.some(s=>!db.objectStoreNames.contains(s)))throw Error('fixture store absent');await new Promise((res,rej)=>{const tx=db.transaction(stores,'readwrite');tx.oncomplete=res;tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error);for(const s of stores)for(const row of rows[s]){if(row.user_id!=='10000000-0000-4000-8000-000000000001'||!/^20000000-0000-4000-8000-00000000000[12]$/.test(row.person_id))throw Error('foreign fixture');tx.objectStore(s).put(row)}});return stores.map(s=>[s,rows[s].length])}finally{db.close()}}""",payload)
    x.require(dict(result)=={k:len(v) for k,v in payload.items()},'supply fixture incomplete')
def facts(p):
    # Compare exact clinical identities and factual fields; sync transport metadata excluded.
    return p.evaluate("""async()=>{const fields={fornecimentos:['id','user_id','person_id','status','origem'],fornecimento_ciclos:['id','processo_id','status','inicio','fim'],fornecimento_itens:['id','processo_id','ciclo_id','medicamento_id','quantidade_mensal'],fornecimento_documentos:['id','processo_id','ciclo_id','document_id','estado'],retiradas:['id','status','data','medicamento_id','fornecimento_id','fornecimento_ciclo_id','quantidade_retirada'],medicamentos:['id','status','dosagem','estoque_quantidade','estoque_unidade_medida'],doseLogs:['id','medicamento_id','data','horario','tomado_em','ignorado_em','quantidade']};const db=await new Promise((res,rej)=>{const r=indexedDB.open('vault-db');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});try{const out={};for(const [store,keys] of Object.entries(fields)){const rows=await new Promise((res,rej)=>{const r=db.transaction(store,'readonly').objectStore(store).getAll();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});out[store]=rows.map(row=>keys.map(k=>row[k]??null)).sort((a,b)=>String(a[0]).localeCompare(String(b[0])))}return out}finally{db.close()}}""")
def supply_url(ids):
    return q.ORIGIN+'/saude/fornecimento?'+urlencode({'id':ids['sa']['id'],'medicamento_id':ids['a']['id'],'ciclo_id':ids['c0']['id']})+'#processo-atual'
def run(p,rows,ids,out,key):
    stages=[]
    q.login(p);x.h.seed_fixture(p);seed_supply(p);x.seed_device(p)
    p.goto(q.ORIGIN+'/saude/medicamentos');wait_ready(p)
    p.get_by_role('button',name='Lista',exact=True).click()
    expect(card(p,rows['normal'])).to_have_count(1,timeout=45000)
    medqa.choose(p,'Histórico');expect(card(p,rows['period_elapsed'])).to_have_count(1);expect(card(p,rows['closed'])).to_have_count(1)
    p.get_by_role('button',name='Grupos',exact=True).click()
    expect(card(p,rows['period_elapsed'])).to_have_count(1);expect(card(p,rows['closed'])).to_have_count(1)
    expect(p.locator('#medicamentos-suspensos')).to_have_count(1)
    expect(card(p,rows['normal'])).to_have_count(0)
    checkpoint(out,key,stages,'history partition and exact card counts')
    before=facts(p)
    # Offline reading in already-loaded list; cut both browser and loopback transport.
    p.context.set_offline(True)
    with q.LOCK:q.OUTAGE=True
    try:
        p.wait_for_function('navigator.onLine===false')
        medqa.choose(p,'Prazo decorrido')
        c=card(p,rows['period_elapsed']);expect(c).to_have_count(1)
        c.locator('[data-vault-med360-entry=name]').click()
        d=p.locator('[data-vault-med360-sheet]');expect(d).to_be_visible()
        d.get_by_role('tab',name='Rotina',exact=True).click()
        expect(d).to_contain_text('Isso não confirma conclusão clínica')
        p.keyboard.press('Escape');expect(d).to_have_count(0)
        expect(card(p,rows['closed'])).to_have_count(0)
        x.require(facts(p)==before,'offline read changed clinical facts')
    finally:
        with q.LOCK:q.OUTAGE=False
        p.context.set_offline(False)
    p.wait_for_function('navigator.onLine===true')
    medqa.choose(p,'Ativos');expect(card(p,rows['normal'])).to_be_visible()
    checkpoint(out,key,stages,'offline read, no factual mutation, reconnect')
    p.goto(supply_url(ids));wait_ready(p)
    panel=p.locator('section[aria-label="Situação operacional confirmada do fornecimento"]')
    expect(panel).to_be_visible(timeout=45000)
    expect(panel).to_contain_text(shown_day('2026-11-10'));expect(panel).to_contain_text(shown_day('2026-12-01'))
    expect(panel).to_contain_text('não é realização')
    expect(panel).to_contain_text('sem vínculo com processo/ciclo')
    expect(panel).to_contain_text(shown_day('2026-11-12'))
    expect(p.get_by_text('QA FORNECIMENTO BETA',exact=True)).to_have_count(0)
    p.screenshot(path=str(out/(key+'-supply.png')),animations='disabled')
    # Scheduled withdrawal is a real destination, with scoped context retained.
    panel.get_by_role('button',name='Abrir retirada agendada').click()
    q.path_is(p,'/saude/retiradas/detalhes')
    params=parse_qs(urlsplit(p.url).query)
    x.require(params.get('id')==[ids['scheduled']['id']],'wrong withdrawal identity')
    back=urlsplit(params['return_to'][0]);bp=parse_qs(back.query)
    x.require(bp.get('id')==[ids['sa']['id']] and bp.get('medicamento_id')==[ids['a']['id']] and bp.get('ciclo_id')==[ids['c0']['id']],'lost supply return context')
    p.get_by_role('button',name='Voltar à origem da retirada').click()
    q.path_is(p,'/saude/fornecimento');expect(panel).to_be_visible(timeout=45000)
    checkpoint(out,key,stages,'scheduled withdrawal exact round trip')
    panel.get_by_role('button',name=re.compile('Conferir retirada existente')).click()
    expect(p.locator('#ciclo-atual').get_by_role('tab',name='Retiradas',exact=True)).to_have_attribute('aria-selected','true')
    expect(p.locator('#ciclo-atual').get_by_role('button',name='Vincular retirada a este ciclo',exact=True)).to_be_visible()
    x.require(facts(p)==before,'review selection wrote a clinical link')
    panel.get_by_role('button',name='Continuar ciclo existente').click()
    expect(p.locator('#tab-'+ids['c1']['id']+'-overview')).to_have_attribute('aria-selected','true')
    expect(p.get_by_role('button',name='Vincular retirada a este ciclo',exact=True)).to_have_count(0)
    expect(p.locator('#ciclo-atual').get_by_role('tab',name='Retiradas',exact=True)).to_have_attribute('aria-selected','false')
    x.require(facts(p)==before,'switching cycles persisted clinical facts')
    # The creation control lives in a deliberately collapsed native disclosure.
    # Open it through the actual summary; assert visible disabled state, not absence.
    expect(panel).to_contain_text('Documentação em preparação')
    expect(panel).to_contain_text('Continue esse ciclo; não crie outro.')
    next_cycle=p.locator('#supply-next-cycle-m136')
    expect(next_cycle).to_have_count(1)
    next_cycle.locator('summary').click()
    expect(next_cycle).to_have_attribute('open','')
    create=next_cycle.get_by_role('button',name='Preparar próximo ciclo',exact=True)
    expect(create).to_be_visible()
    expect(create).to_be_disabled()
    expect(next_cycle).to_contain_text('Já existe um ciclo em preparação. Continue nele antes de abrir outro.')
    p.screenshot(path=str(out/(key+'-duplicate-cycle-block.png')),animations='disabled')
    next_cycle.locator('summary').click()
    panel.get_by_role('button',name=re.compile('Conferir e reutilizar documentos existentes|Consultar documentos do ciclo')).click()
    expect(p.locator('#tab-'+ids['c1']['id']+'-documents')).to_have_attribute('aria-selected','true')
    x.require(facts(p)==before,'navigation created an unintended clinical write')
    checkpoint(out,key,stages,'unlinked review, cycle reset, duplicate cycle disabled, documents, no mutation')
    # Explicit URL for a withdrawal already linked to another cycle: no link
    # action or document context may inherit it.
    invalid=q.ORIGIN+'/saude/fornecimento?'+urlencode({'id':ids['sa']['id'],'medicamento_id':ids['a']['id'],'ciclo_id':ids['c1']['id'],'retirada_id':ids['scheduled']['id']})
    p.goto(invalid);wait_ready(p)
    expect(p.locator('#tab-'+ids['c1']['id']+'-overview')).to_be_visible(timeout=45000)
    p.locator('#ciclo-atual').get_by_role('tab',name='Retiradas',exact=True).click()
    expect(p.get_by_role('button',name='Vincular retirada a este ciclo',exact=True)).to_have_count(0)
    expect(p.get_by_text('Selecione uma retirada existente em Vincular outra retirada, acima.',exact=False)).to_be_visible()
    x.require(facts(p)==before,'incompatible withdrawal URL changed clinical facts')
    checkpoint(out,key,stages,'incompatible withdrawal URL refused')
    # Real profile change through existing UI; old explicit process URL must fail closed.
    p.goto(q.ORIGIN+'/pessoas');wait_ready(p)
    beta=p.locator('article').filter(has=p.get_by_role('heading',name=q.NAME_B,exact=True))
    expect(beta).to_have_count(1,timeout=45000);beta.get_by_role('button').first.click()
    expect(beta.get_by_text('Ativa',exact=True)).to_be_visible(timeout=45000)
    p.goto(q.ORIGIN+'/saude/medicamentos');wait_ready(p)
    medqa.choose(p,'Ativos')
    expect(card(p,ids['b'])).to_have_count(1,timeout=45000)
    expect(card(p,rows['normal'])).to_have_count(0)
    p.goto(supply_url(ids));wait_ready(p)
    expect(p.get_by_text('Este processo não está disponível para a pessoa ou medicamento selecionado. Escolha um processo acima.',exact=True)).to_be_visible(timeout=45000)
    expect(panel).to_have_count(0)
    expect(p.get_by_text('QA FORNECIMENTO ALFA',exact=True)).to_have_count(0)
    p.goto(q.ORIGIN+'/saude/fornecimento?id='+ids['sb']['id']);wait_ready(p)
    expect(panel).to_be_visible(timeout=45000)
    expect(p.get_by_role('heading',name='QA FORNECIMENTO BETA',exact=True)).to_be_visible()
    x.require(facts(p)==before,'profile switch altered clinical facts')
    checkpoint(out,key,stages,'person switch and foreign process refusal')
    return dict(no_duplicate_history=True,offline_read_resume=True,scheduled_return=True,unlinked_review_no_write=True,existing_cycle=True,duplicate_cycle_block=True,review_context_reset=True,incompatible_withdrawal_refused=True,document_tab=True,person_switch=True,foreign_process_refused=True)
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--out',type=Path,required=True);ap.add_argument('--evidence',type=Path,required=True);ap.add_argument('--sha',required=True);a=ap.parse_args()
    a.evidence.mkdir(parents=True,exist_ok=True);q.ROOT=a.out.resolve();x.require((q.ROOT/'index.html').is_file(),'no real export')
    rows,ids=fixture();ids['a']=rows['normal']
    seen=set();shift_fixture_dates(q.TABLES,seen);shift_fixture_dates(rows,seen);shift_fixture_dates(ids,seen)
    srv=q.ThreadingHTTPServer(('127.0.0.1',8765),x.Server);threading.Thread(target=srv.serve_forever,daemon=True).start()
    report={'sha':a.sha,'cases':{},'failures':{},'scope':'Chromium synthetic read-only, no production, not PG/native','clock':'real browser clock; fixture dates shifted by common calendar delta','fixture_anchor':DAY,'real_day':REAL_DAY.isoformat(),'delta_days':DELTA.days}
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(headless=True)
            for width,auth in [(320,'legacy'),(430,'premium')]:
                x.AUTH_MODE=auth;ctx=q.new_context(browser,width);p=ctx.new_page();key=f'{width}-{auth}'
                try:report['cases'][key]=run(p,rows,ids,a.evidence,key)
                except Exception as e:
                    report['failures'][key]=[str(e),traceback.format_exc()]
                    p.screenshot(path=str(a.evidence/(key+'-failure.png')))
                finally:ctx.close()
                print('MED360 RESIDUAL',key,'FAIL' if key in report['failures'] else 'PASS',flush=True)
            browser.close()
    finally:srv.shutdown()
    report['status']='PASS' if len(report['cases'])==2 and not report['failures'] else 'FAIL'
    (a.evidence/'measurements.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
    raise SystemExit(report['status']!='PASS')
if __name__=='__main__':main()
