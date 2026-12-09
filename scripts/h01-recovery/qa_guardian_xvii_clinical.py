#!/usr/bin/env python3
"""Actual exported history + R06 drawer; loopback synthetic data, no clinical writes."""
import argparse,json,threading,traceback
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright,expect
import qa_h01_recovery as x
q=x.q
h=x.h
DAY='2026-11-28'
PROOF=None
PROOF_MODE='valid'
READS=[]
class Server(x.Server):
    def do_POST(self):
        if self.path.split('?')[0]=='/rest/v1/rpc/vault_macro02_read_dose_receipts':
            payload=self.input_json()
            ids=payload.get('p_ids',[]) if isinstance(payload,dict) else []
            READS.append(ids)
            if PROOF_MODE!='valid' or PROOF['id'] not in ids:
                return self.js(200,[])
            return self.js(200,[PROOF])
        return super().do_POST()

def fixtures():
    global PROOF
    rows=x.fixtures(DAY)
    dose=next(d for d in q.TABLES['doseLogs'] if d['medicamento_id']==rows['taken']['id'])
    dose.update(tomado_em=DAY+'T12:00:00Z',created_at=DAY+'T10:30:00Z',updated_at=DAY+'T15:30:00Z')
    before=dict(dose);before.pop('tomado_em',None);before['updated_at']=before['created_at']
    PROOF={'id':dose['id'],'user_id':q.USER,'person_id':q.PERSON_A,'medication_id':dose['medicamento_id'],'committed_at':DAY+'T16:00:00Z',
           'ack':{'version':1,'operationId':h.uid(8,111),'dose':dict(dose),'deleted':False},'previous':before}
    # Distinct real host fixtures: separate low/empty, unit-only, and zero+unit.
    from copy import deepcopy
    for key,source,n,quantity,unit in [
        ('low','normal',981,1,'comprimido'),
        ('unit_only','unit',982,35,'capsula'),
        ('missing_unit','unit',983,35,None),
    ]:
        row=deepcopy(rows[source]);row.update(id=h.uid(3,n),nome='QA R06 '+key.upper(),estoque_quantidade=quantity,estoque_unidade_medida=unit)
        if row.get('catalog_snapshot'):
            row['catalog_snapshot']['reference']['canonicalName']=row['nome']
            row['catalog_snapshot']['lookup_key']=row['nome'].lower()
        rows[key]=row;q.TABLES['medicamentos'].append(row)
    return rows,dose

def run(page,rows,dose,evidence,width):
    global PROOF_MODE
    page.clock.install(time=datetime.fromisoformat(DAY+'T17:30:00+00:00').astimezone(ZoneInfo('America/Sao_Paulo')))
    q.login(page);h.seed_fixture(page)
    page.goto(q.ORIGIN+'/saude/medicamentos/historico?id='+dose['medicamento_id']+'&day='+DAY+'&month='+DAY[:7])
    planned=page.get_by_text('Programada · 10:00',exact=True)
    expect(planned).to_be_visible(timeout=45000)
    expect(page.get_by_text('Horário real: 09:00',exact=True)).to_be_visible(timeout=45000)
    # The prior screenshot showed a collapsed text track and overlapping quantity.
    box=planned.bounding_box()
    x.require(box and box['width']>=100 and box['height']<=36,'history fact text track collapsed')
    x.require(page.evaluate('document.documentElement.scrollWidth<=innerWidth+2'),'history overflow')
    summary=page.get_by_text('Horários e origem do registro',exact=True)
    expect(summary).to_have_count(1);summary.click()
    details=summary.locator('xpath=..')
    device=details.get_by_text('Registro desta ocorrência (relógio do dispositivo)',exact=True).locator('xpath=..')
    cloud=details.get_by_text('Confirmação da revisão na nuvem',exact=True).locator('xpath=..')
    expect(device).to_contain_text('Não comprovado');expect(cloud).to_contain_text('Não comprovado')
    def row_snapshot():
        return page.evaluate('''async id=>{if(location.origin!=='http://127.0.0.1:8765')throw Error('nonlab');const db=await new Promise((ok,fail)=>{const r=indexedDB.open('vault-db');r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});try{const row=await new Promise((ok,fail)=>{const r=db.transaction('doseLogs','readonly').objectStore('doseLogs').get(id);r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});return {id:row.id,user_id:row.user_id,person_id:row.person_id,medicamento_id:row.medicamento_id,data:row.data,horario:row.horario,tomado_em:row.tomado_em,ignorado_em:row.ignorado_em,quantidade:row.quantidade,updated_at:row.updated_at}}finally{db.close()}}''',dose['id'])
    before=row_snapshot()
    PROOF_MODE='valid';start=len(READS)
    verify=details.get_by_role('button',name='Conferir recibo na nuvem',exact=True);verify.click()
    expect(device).to_contain_text('12:30:00',timeout=15000);expect(cloud).to_contain_text('13:00:00',timeout=15000)
    x.require(len(READS)>start and READS[-1]==[dose['id']],'explicit scoped receipt request not observed')
    x.require(row_snapshot()==before,'read-only receipt altered dose')
    x.require(page.evaluate('document.documentElement.scrollWidth<=innerWidth+2'),'history overflow')
    details.screenshot(path=str(evidence/f'{width}-receipt.png'),animations='disabled')
    PROOF_MODE='missing';verify.click()
    expect(details.get_by_role('status')).to_contain_text('Recibo correspondente não comprovado',timeout=15000)
    expect(device).to_contain_text('Não comprovado');expect(cloud).to_contain_text('Não comprovado')
    x.require(row_snapshot()==before,'missing receipt altered dose')
    PROOF_MODE='valid'
    # The host's factual states must remain independent, with one contextual destination.
    page.goto(q.ORIGIN+'/saude/medicamentos');q.wait_nav(page)
    page.get_by_role('button',name='Lista',exact=True).click()
    cases=[
        ('low',['Estoque baixo'],['Unidade do estoque diferente','Saldo registrado zerado']),
        ('zero',['Saldo registrado zerado'],['Unidade do estoque diferente','Estoque baixo']),
        ('unit_only',['Unidade do estoque diferente'],['Saldo registrado zerado','Estoque baixo']),
        ('unit',['Saldo registrado zerado','Unidade do estoque diferente'],['Estoque baixo']),
        ('missing_unit',['Unidade do estoque não informada'],['Unidade do estoque diferente','Saldo registrado zerado']),
        ('negative',['Saldo divergente'],['Saldo registrado zerado','Estoque baixo']),
    ]
    for density in ('Compactos','Conforto'):
        page.get_by_role('button',name=density,exact=True).click()
        # MC01: keep the existing list geometry, no duplicated zero-dose estimate.
        zero_card=h.card(page,rows['zero']['nome']);expect(zero_card).to_be_visible()
        expect(zero_card.locator('[data-vault-h01-stock-note]').filter(has_text='≈ 0 doses')).to_have_count(0)
        for key,required,absent in cases:
            card=h.card(page,rows[key]['nome']);expect(card).to_be_visible(timeout=45000)
            card.locator('[data-vault-med360-entry="name"]').click()
            sheet=page.locator('[data-vault-med360-sheet]');expect(sheet).to_be_visible(timeout=15000)
            expect(sheet.get_by_role('tab')).to_have_count(5)
            sheet.get_by_role('tab',name='Ações',exact=True).click()
            occurrence=sheet.locator('[data-vault-r06-stock-context]');expect(occurrence).to_have_count(1);expect(occurrence).to_be_visible()
            for title in required:expect(occurrence.get_by_text(title,exact=True)).to_be_visible()
            for title in absent:expect(occurrence.get_by_text(title,exact=True)).to_have_count(0)
            if key in ('unit','unit_only'):expect(occurrence).to_contain_text('A divergência não comprova erro na dose.')
            button=occurrence.get_by_role('button',name='Consultar estoque',exact=True);expect(button).to_have_count(1)
            x.require(button.bounding_box()['height']>=43,'stock target smaller than 44px')
            occurrence.screenshot(path=str(evidence/f'{width}-{density}-{key}-stock-context.png'),animations='disabled')
            button.click()
            expect(sheet.get_by_role('tab',name='Estoque',exact=True)).to_have_attribute('aria-selected','true')
            expect(sheet).to_be_visible();expect(sheet.get_by_role('tab',name='Estoque',exact=True)).to_be_focused()
            x.require(page.evaluate('document.documentElement.scrollWidth<=innerWidth+2'),'drawer overflow')
            sheet.get_by_role('button',name='Fechar Gaveta de medicamentos',exact=True).click()
            expect(sheet).to_have_count(0)
    return {'historyReceipt':'PASS','missingReceipt':'PASS','readOnly':'PASS','stockContext':'PASS','stockCases':len(cases)*2}

def main():
    a=argparse.ArgumentParser();a.add_argument('--out',type=Path,required=True);a.add_argument('--evidence',type=Path,required=True);a.add_argument('--sha',required=True);args=a.parse_args()
    q.ROOT=args.out.resolve();x.require((q.ROOT/'index.html').is_file(),'real export missing');args.evidence.mkdir(parents=True,exist_ok=True)
    rows,dose=fixtures();server=q.ThreadingHTTPServer(('127.0.0.1',8765),Server);threading.Thread(target=server.serve_forever,daemon=True).start()
    report={'sha':args.sha,'synthetic':True,'cases':{},'failures':{}}
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(headless=True)
            for width in (320,360,390,430):
                x.AUTH_MODE='legacy';ctx=q.new_context(browser,width);p=ctx.new_page()
                try:
                    report['cases'][str(width)]=run(p,rows,dose,args.evidence,width)
                    print('GUARDIAN XVII browser PASS',width,flush=True)
                except Exception as exc:
                    report['failures'][str(width)]=str(exc);traceback.print_exc()
                    p.screenshot(path=str(args.evidence/f'{width}-failure.png'),full_page=True)
                finally:ctx.close()
            browser.close()
    finally:
        server.shutdown()
        report['status']='PASS' if not report['failures'] and len(report['cases'])==4 else 'FAIL'
        (args.evidence/'guardian-xvii-clinical-browser.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    x.require(report['status']=='PASS','clinical browser contract failed')
if __name__=='__main__':main()
