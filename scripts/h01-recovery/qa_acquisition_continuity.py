#!/usr/bin/env python3
"""Actual exported acquisition and appearance routes, loopback synthetic records.
Read-only browser journey. Actual Dexie writer/ACK/rollback covered by CE13.
No real clinical data or remote clinical write."""
import argparse, json, re, threading
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import urlencode, parse_qs, urlsplit
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright, expect
import qa_browser as q
import qa_h01_recovery as h

def require(ok,msg):
    if not ok: raise AssertionError(msg)

def fixtures(day):
    med_other='30000000-0000-4000-8000-000000000003'
    meds=[q.med(q.MED_A,q.PERSON_A,q.MEDNAME_A),q.med(med_other,q.PERSON_A,'QA MEDICAMENTO OUTRO'),q.med(q.MED_B,q.PERSON_B,q.MEDNAME_B)]
    for med in meds:
        med.update(formato='comprimido',cores=['#AABBCC'],laboratorio_etiqueta='EMS',tipo_receita='comum',estoque_quantidade=10,estoque_unidade_medida='comprimidos',estoque_unidade_por_dose=1)
    def row(n,name,offset,med=q.MED_A,person=q.PERSON_A,planned=False,document=False):
        date=(day-timedelta(days=offset)).isoformat()
        created=(day-timedelta(days=offset+3 if planned else offset)).isoformat()+'T15:00:00Z'
        return {'id':f'50000000-0000-4000-8000-{n:012d}','user_id':q.USER,'person_id':person,'medicamento_id':med,'data':date,'data_aquisicao':None if document else date,'tipo_aquisicao':None if document else 'comprado','quantidade':None if document else 3,'observacoes':'[VAULT:PRODUTO]'+json.dumps({'manufacturer':name},ensure_ascii=False),'created_at':created,'updated_at':created,'synced':True}
    # The latest Aché receipt must follow an actual Teuto receipt, not its own
    # spelling alias. Another medication provides the same-manufacturer negative case.
    rows=[row(1,'Aché',1),row(2,'Ache',4),row(3,'Teuto',3),row(4,'Cimed',1,med=med_other),row(5,'Eurofarma',1,med=q.MED_B,person=q.PERSON_B),row(6,'Sandoz',0,planned=True),row(7,'Germed',2,document=True),row(8,'cimed',3,med=med_other)]
    q.TABLES['medicamentos']=meds;q.TABLES['renovacoes']=rows
    return meds,rows

def seed(page,meds,rows):
    require(page.url.startswith(q.ORIGIN+'/'),'fixture origin refused')
    page.evaluate("""async data=>{const db=await new Promise((res,rej)=>{const r=indexedDB.open('vault-db');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});try{await new Promise((res,rej)=>{const tx=db.transaction(['medicamentos','renovacoes'],'readwrite');tx.oncomplete=res;tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error);for(const [s,rows] of Object.entries(data))for(const row of rows){if(row.user_id!=='10000000-0000-4000-8000-000000000001')throw Error('nonfixture');tx.objectStore(s).put(row)}})}finally{db.close()}}""",{'medicamentos':meds,'renovacoes':rows})
    page.reload();q.wait_nav(page)

def facts(page):
    return page.evaluate("""async()=>{const db=await new Promise((res,rej)=>{const r=indexedDB.open('vault-db');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});try{const read=(store,key)=>new Promise((res,rej)=>{const req=db.transaction(store).objectStore(store).get(key);req.onsuccess=()=>res(req.result);req.onerror=()=>rej(req.error)});const med=await read('medicamentos','30000000-0000-4000-8000-000000000001');const receipt=await read('renovacoes','50000000-0000-4000-8000-000000000001');const count=await new Promise((res,rej)=>{const r=db.transaction('renovacoes').objectStore('renovacoes').count();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});return {balance:med.estoque_quantidade,label:med.laboratorio_etiqueta,colors:med.cores,receipt:receipt.observacoes,count}}finally{db.close()}}""")

def result_value(preview):
    return preview.locator('dt',has_text='Resultado esperado').locator('..').locator('dd')

def run(browser,width,meds,rows,out):
    ctx=q.new_context(browser,width);p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)[:400]))
    try:
        q.login(p);seed(p,meds,rows);before=facts(p)
        origin='/saude/medicamentos?tab=ativos'
        p.goto(q.ORIGIN+'/saude/renovacao/nova?'+urlencode({'medicamento_id':q.MED_A,'return_to':origin}))
        quantity=p.locator('section[aria-label="Quantidade registrada"]');preview=p.locator('section[aria-label="Conferência final do estoque"]')
        expect(preview).to_be_visible(timeout=45000);expect(quantity).to_have_count(1)
        units=quantity.locator('input[type=number]');expect(units).to_be_visible()
        units.fill('5');expect(result_value(preview)).to_have_text(re.compile(r'^15\b'))
        quantity.get_by_role('button',name='Por embalagens').click()
        quantity.get_by_label('Caixas recebidas').fill('2');quantity.get_by_label('Unidades por caixa').fill('3')
        quantity.get_by_role('checkbox').check();quantity.get_by_role('button',name='Aplicar total conferido').click()
        expect(result_value(preview)).to_have_text(re.compile(r'^16\b'))
        quantity.get_by_label('Caixas recebidas').fill('3');expect(result_value(preview)).to_have_text('A conferir')
        quantity.get_by_role('button',name='Por unidades').click();expect(units).to_have_value('');units.fill('5')
        history=p.locator('[data-aq02-history]');expect(history).to_be_visible();history.locator(':scope > summary').click()
        items=history.locator('[data-aq02-manufacturer]');expect(items).to_have_count(2)
        expect(items.first).to_contain_text('Aché');expect(items.first).to_contain_text('2 aquisições registradas')
        require(not re.search('Cimed|Eurofarma|Sandoz|Germed',history.inner_text()),'foreign or nonreceipt manufacturer')
        history.get_by_text('Consultar registros',exact=True).first.click();expect(history.locator('[data-aq02-event]:visible')).to_have_count(2)
        items.filter(has_text='Teuto').click();expect(p.get_by_role('button',name='Personalizar após salvar',exact=True)).to_be_visible()
        p.get_by_role('button',name='Personalizar após salvar',exact=True).click();expect(p.get_by_role('button',name='Personalizar após salvar',exact=True)).to_have_attribute('aria-pressed','true')
        p.get_by_role('radio',name=re.compile('Informar a quantidade que tenho agora')).check()
        p.get_by_placeholder('Ex.: 18').fill('8');expect(result_value(preview)).to_have_text(re.compile(r'^8\b'))
        p.screenshot(path=str(out/f'aq01-st03-{width}.png'),full_page=True,animations='disabled')
        require(p.evaluate('document.documentElement.scrollWidth<=innerWidth+2'),'acquisition overflow')
        receipt_url='/saude/renovacao/detalhes?'+urlencode({'id':rows[0]['id'],'receipt_result':'1','stock_review':'counted','receipt_origin':origin})
        p.goto(q.ORIGIN+receipt_url)
        result=p.locator('section[aria-label="Resultado da aquisição"]');expect(result).to_be_visible(timeout=45000);expect(result).to_contain_text('Aquisição registrada')
        expect(result.get_by_role('button',name='Revisar registros anteriores')).to_be_visible()
        expect(result.get_by_text('Mudança de fabricante',exact=True)).to_be_visible()
        expect(result.get_by_role('button',name='Revisar aparência',exact=True)).to_be_visible()
        result.get_by_role('button',name='Revisar aparência',exact=True).click()
        q.path_is(p,'/saude/medicamentos/editar')
        panel=p.locator('#acquisition-appearance')
        try:
            expect(panel).to_be_visible(timeout=45000)
        except Exception:
            print('AQ03_DIAG', json.dumps({'url': p.url, 'errors': errors, 'body': p.locator('body').inner_text()[:400]}, ensure_ascii=False))
            raise
        expect(panel.get_by_label('Laboratório na etiqueta (opcional)')).to_have_value('EMS')
        expect(p.get_by_text('Posologia & Uso',exact=True)).to_have_count(0)
        expect(p.get_by_role('button',name='Salvar aparência')).to_be_disabled()
        require(parse_qs(urlsplit(p.url).query).get('acquisition_id')==[rows[0]['id']],'wrong receipt editor')
        p.screenshot(path=str(out/f'aq03-editor-{width}.png'),full_page=True,animations='disabled')
        panel.get_by_role('button',name='Voltar à aquisição').click();q.path_is(p,'/saude/renovacao/detalhes')
        expect(result.get_by_role('button',name='Revisar registros anteriores')).to_be_visible(timeout=45000)
        require(parse_qs(urlsplit(p.url).query).get('id')==[rows[0]['id']],'wrong return receipt')
        # A historical change remains visible as history, but cannot suggest
        # overwriting today's appearance. An equivalent manufacturer spelling
        # is not a change even when the receipt is the latest for its medication.
        for receipt,changed in ((rows[2],True),(rows[3],False)):
            p.goto(q.ORIGIN+'/saude/renovacao/detalhes?'+urlencode({'id':receipt['id'],'receipt_result':'1','receipt_origin':origin}))
            expect(result).to_be_visible(timeout=45000)
            expect(result.get_by_text('Mudança de fabricante',exact=True)).to_have_count(1 if changed else 0)
            expect(result.get_by_role('button',name='Revisar aparência',exact=True)).to_have_count(0)
        # A manufacturer mismatch requiring readback review cannot expose
        # an appearance action until the recorded manufacturer is checked.
        p.goto(q.ORIGIN+receipt_url+'&manufacturer_review=1')
        expect(result).to_be_visible(timeout=45000)
        expect(result.get_by_text(re.compile('Confira o fabricante registrado nesta aquisição'))).to_be_visible()
        expect(result.get_by_role('button',name='Revisar aparência',exact=True)).to_have_count(0)
        # Same account/person but wrong medication receipt must not expose the editor.
        p.goto(q.ORIGIN+'/saude/medicamentos/editar?'+urlencode({'id':q.MED_A,'intent':'posologia','acquisition_id':rows[3]['id']}))
        expect(p.get_by_role('heading',name='Aquisição não disponível')).to_be_visible(timeout=45000)
        expect(p.get_by_role('button',name='Salvar aparência')).to_have_count(0)
        require(facts(p)==before,'read-only routes changed receipt, balance or appearance')
        require(not errors,'runtime errors: '+str(errors))
        return {'width':width,'passed':True,'readOnly':True,'latestChangeEditor':True,'historicalChangeNoEditor':True,'aliasNoEditor':True,'receiptMismatchNoEditor':True}
    finally:
        ctx.close()

def main():
    ap=argparse.ArgumentParser();ap.add_argument('--out',type=Path,required=True);ap.add_argument('--evidence',type=Path,required=True);ap.add_argument('--sha',required=True);args=ap.parse_args()
    q.ROOT=args.out.resolve();args.evidence.mkdir(parents=True,exist_ok=True)
    meds,rows=fixtures(datetime.now(ZoneInfo('America/Sao_Paulo')).date());h.AUTH_MODE='legacy'
    server=q.ThreadingHTTPServer(('127.0.0.1',8765),h.Server);threading.Thread(target=server.serve_forever,daemon=True).start()
    report={'sha':args.sha,'cells':[],'synthetic':True,'limitation':'Actual static routes, read-only local fixture. CE13 covers real writer and synthetic ACK; no production, physical or remote certification.'}
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(headless=True)
            for width in (320,430): report['cells'].append(run(browser,width,meds,rows,args.evidence))
            browser.close()
    finally:
        server.shutdown();(args.evidence/'report.json').write_text(json.dumps(report,indent=2))
    require(len(report['cells'])==2,'incomplete route matrix')
    print('AQ01_AQ02_AQ03_ST03_REAL_ROUTES_PASS')
if __name__=='__main__':main()
