#!/usr/bin/env python3
"""Real Chromium against exported VAULT, entirely synthetic local fixture."""
import argparse, json, threading, traceback
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright, expect
import qa_browser as q
import qa_h01_h04 as h
def require(ok,msg):
    if not ok: raise AssertionError(msg)
def no_overflow(page):
    require(page.evaluate('document.documentElement.scrollWidth<=innerWidth+2'),'horizontal overflow')
def run(page,evidence,width):
    q.login(page)
    h.seed_fixture(page)
    page.goto(q.ORIGIN+'/')
    q.wait_nav(page)
    meds=page.locator('#home-acessos-medicamentos')
    expect(meds).to_be_visible(timeout=60000)
    expect(page.locator('[data-vault-ui360-r4-routine]')).to_be_visible()
    require(meds.count()==1,'duplicate medicine access')
    require(page.evaluate("""()=>{const a=document.querySelector('[data-vault-ui360-r4-routine]'),b=document.querySelector('#home-acessos-medicamentos');return Boolean(a&&b&&(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING));}"""),'routine order')
    # Same persisted preference, two real densities.
    home_modes=page.get_by_role("group",name="Visualização da Home")
    complete=home_modes.get_by_role("button",name="Completo",exact=True)
    expect(complete).to_be_enabled(timeout=60000)
    complete.click()
    expect(complete).to_have_attribute("aria-pressed","true")
    optional=page.locator('[data-vault-home-optional-p6="organization"]')
    expect(optional).to_be_visible(timeout=20000)
    no_overflow(page)
    page.screenshot(path=str(evidence/f'home-complete-{width}.png'),full_page=True)
    essential=home_modes.get_by_role("button",name="Essencial",exact=True)
    expect(essential).to_be_enabled(timeout=30000)
    essential.click()
    expect(essential).to_have_attribute("aria-pressed","true")
    expect(optional).to_be_hidden(timeout=20000)
    expect(meds).to_be_visible()
    no_overflow(page)
    page.reload();q.wait_nav(page);expect(optional).to_be_hidden(timeout=20000)
    page.screenshot(path=str(evidence/f'home-essential-{width}.png'),full_page=True)
    # Actual scoped document detail and canonical attachment preview.
    doc=q.TABLES['documents'][0]
    page.goto(q.ORIGIN+'/saude/documentos/detalhes?id='+doc['id'])
    q.wait_nav(page)
    expect(page.locator('#documento-saude-arquivos')).to_be_visible(timeout=60000)
    expect(page.locator('[aria-label="Datas documentadas"]')).to_be_visible()
    expect(page.locator('#documento-saude-vinculo')).to_be_visible()
    require(page.evaluate("""()=>{const a=document.querySelector('#documento-saude-arquivos'),b=document.querySelector('#documento-saude-dados');return Boolean(a&&b&&(a.compareDocumentPosition(b)&Node.DOCUMENT_POSITION_FOLLOWING));}"""),'files before complementary metadata')
    preview=page.get_by_text('Nomes contextuais disponíveis (1)',exact=True)
    expect(preview).to_be_visible();preview.click()
    expect(page.get_by_text('Regularizar nomes de apresentação',exact=True)).to_be_visible()
    no_overflow(page);page.screenshot(path=str(evidence/f'document-{width}.png'),full_page=True)
    # Actual clinical timeline, nested disclosures and filter with keyboard.
    response=page.goto(q.ORIGIN+'/saude/linha-clinica')
    require(response is not None and response.ok,'clinical timeline route did not load')
    q.path_is(page,'/saude/linha-clinica')
    # This route has always used contextual navigation, not the global BottomNav.
    # Require the exact accessible return target and an authenticated scoped projection.
    expect(page.get_by_role('heading',name='Linha clínica',exact=True)).to_be_visible(timeout=60000)
    back=page.get_by_role('link',name='Voltar à origem da Linha Clínica',exact=True)
    expect(back).to_be_visible()
    expect(back).to_have_attribute('href','/saude/minha-saude')
    expect(page.get_by_role('navigation',name='Navegação principal')).to_have_count(0)
    expect(page.get_by_text('Somente fatos desta pessoa',exact=True)).to_be_visible(timeout=60000)
    day=page.locator('section[aria-live="polite"] > details').first
    expect(day).to_be_visible(timeout=60000)
    episode=day.locator('details').first
    expect(episode).to_be_visible();episode.locator('summary').click()
    expect(episode.locator('article').first).to_be_visible()
    no_overflow(page)
    search=page.get_by_placeholder('Especialidade, procedimento, evolução…')
    search.fill('QA');search.press('Tab')
    no_overflow(page)
    page.evaluate("document.documentElement.style.fontSize='125%';")
    no_overflow(page)
    page.screenshot(path=str(evidence/f'timeline-{width}.png'),full_page=True)
    page.evaluate("document.documentElement.style.fontSize='';")
    return {'home':'PASS','document':'PASS','timeline':'PASS','font':'125% web root simulation'}
def main():
    ap=argparse.ArgumentParser();ap.add_argument('--out',type=Path,required=True);ap.add_argument('--evidence',type=Path,required=True);ap.add_argument('--sha',required=True);args=ap.parse_args()
    args.evidence.mkdir(parents=True,exist_ok=True);q.ROOT=args.out.resolve()
    h.fixtures(datetime.now(ZoneInfo('America/Sao_Paulo')).date().isoformat())
    doc=q.TABLES['documents'][0];doc['metadata']={'prescription_date':'07/12/2026','dosage':'1 mg'}
    doc['attachments']=[{'id':h.uid(8,1),'name':'IMG_20261207.JPG','url':q.ORIGIN+'/fixture-image.jpg','type':'image','uploaded_at':q.NOW}]
    server=q.ThreadingHTTPServer(('127.0.0.1',8765),q.Server);threading.Thread(target=server.serve_forever,daemon=True).start()
    results={'sha':args.sha,'synthetic':True,'widths':{},'limitations':['Browser simulation, not physical Android. No clinical or production writes. Brain relation grouping separately exercised by directed contract.']}
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(headless=True)
            for width in (320,360,390,430):
                ctx=q.new_context(browser,width);page=ctx.new_page()
                try:results['widths'][str(width)]=run(page,args.evidence,width)
                except Exception as e:
                    traceback.print_exc();results['widths'][str(width)]={'status':'FAIL','error':str(e)}
                    page.screenshot(path=str(args.evidence/f'failure-{width}.png'),full_page=True)
                finally:ctx.close()
            browser.close()
    finally:
        server.shutdown()
        (args.evidence/'guardian14-residual-browser.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
    require(all(r.get('home')=='PASS' and r.get('document')=='PASS' and r.get('timeline')=='PASS' for r in results['widths'].values()) and len(results['widths'])==4,'real browser residual gate failed')
    print('GUARDIAN XIV real Chromium residual 4 viewports PASS')
if __name__=='__main__':main()
