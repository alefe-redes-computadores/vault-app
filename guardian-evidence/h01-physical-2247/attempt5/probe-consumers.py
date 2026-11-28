import json,sys,threading,re,traceback
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright,expect
sys.path.insert(0,'/vercel/h01-final/scripts/h01-recovery')
import qa_h01_design_fidelity as d
x=d.x
out=Path(sys.argv[1]);evidence=Path(sys.argv[2]);evidence.mkdir(parents=True,exist_ok=True)
x.q.ROOT=out.resolve();d.fixtures()
server=x.q.ThreadingHTTPServer(('127.0.0.1',8765),x.Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
results={}
try:
 with sync_playwright() as pw:
  browser=pw.chromium.launch(headless=True)
  for auth in ('legacy','premium'):
   ctx=x.q.new_context(browser,390);p=ctx.new_page();x.AUTH_MODE=auth; rec={};results[auth]=rec
   try:
    n=len(x.ENROLL_READS);p.clock.install(time=datetime.fromisoformat(d.DAY+'T12:00:00').replace(tzinfo=ZoneInfo('America/Sao_Paulo')))
    x.q.login(p);x.h.seed_fixture(p);x.seed_device(p);p.goto(x.q.ORIGIN+'/saude/medicamentos');x.q.wait_nav(p);expect(x.h.card(p,x.h.NAMES['normal'])).to_be_visible(timeout=45000)
    p.get_by_role('button',name='Lista',exact=True).click();x.check_modal(p,auth);x.require(auth in x.ENROLL_READS[n:],'authority RPC not observed')
    c=x.h.card(p,x.h.NAMES['taken']);expect(c).to_be_visible();rail=c.get_by_role('button',name=re.compile('Ver classificação da receita'))
    expect(rail).to_have_accessible_name(re.compile('cat',re.I))
    rec['rail']=rail.get_attribute('aria-label')
    rail.click();modal=p.locator('[aria-labelledby="vault-regulatory-dialog-title"]');expect(modal).to_be_visible();expect(modal.locator('h2')).to_contain_text('Notificação A · catálogo')
    expect(modal).to_contain_text('Classe conhecida');expect(modal).to_contain_text('Receita pessoal e sua validade são informações independentes')
    rec['modal']=modal.inner_text();modal.screenshot(path=str(evidence/f'{auth}-modal.png'));p.get_by_role('button',name='Fechar classificação da receita').click()
    expect(modal).not_to_be_visible();c.locator('[data-vault-med360-entry=name]').click();sheet=p.locator('[data-vault-med360-sheet]');expect(sheet).to_be_visible()
    sheet.get_by_role('tab',name=re.compile('Receita')).click();expect(sheet).to_contain_text('Notificação A · catálogo');expect(sheet).to_contain_text('Lista regulatória');expect(sheet).to_contain_text('QA A');expect(sheet).to_contain_text('Vínculo documental não comprova validade atual.')
    rec['drawer']=sheet.inner_text();sheet.screenshot(path=str(evidence/f'{auth}-drawer.png'))
    sheet.get_by_role('button',name=re.compile('Abrir detalhes completos')).click();p.wait_for_url(re.compile('/saude/medicamentos/detalhes'),timeout=30000)
    expect(p.get_by_text('Notificação A · catálogo',exact=True).first).to_be_visible(timeout=45000);expect(p.get_by_text(re.compile('Tipo informado: Notificação amarela')).first).to_be_visible()
    rec['details']='class + separately declared type visible';p.screenshot(path=str(evidence/f'{auth}-details.png'),full_page=False)
    rec['status']='PASS'
   except Exception as exc:
    rec.update(status='FAIL',error=str(exc),trace=traceback.format_exc());p.screenshot(path=str(evidence/f'{auth}-failure.png'))
   finally:ctx.close()
  browser.close()
finally:
 server.shutdown();(evidence/'results.json').write_text(json.dumps(results,ensure_ascii=False,indent=2));print(json.dumps({k:{'status':v.get('status'),'error':v.get('error')} for k,v in results.items()},ensure_ascii=False))
raise SystemExit(0 if len(results)==2 and all(v.get('status')=='PASS' for v in results.values()) else 1)
