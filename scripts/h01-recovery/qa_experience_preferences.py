#!/usr/bin/env python3
"""Real Web controls; synthetic account and loopback server. No production writes."""
import argparse, json, threading, traceback
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright, expect
import qa_browser as q
import qa_h01_h04 as h
def choose(scope,group,label):
    button=scope.get_by_role("group",name=group,exact=True).get_by_role("button",name=label,exact=True)
    expect(button).to_be_enabled(timeout=60000)
    button.click()
    expect(button).to_have_attribute("aria-pressed","true",timeout=30000)
    expect(button).to_be_enabled(timeout=30000)
def selected(scope,group,label):
    expect(scope.get_by_role("group",name=group,exact=True).get_by_role("button",name=label,exact=True)).to_have_attribute("aria-pressed","true",timeout=60000)
def run(page,evidence,width):
    q.login(page)
    h.seed_fixture(page)
    page.goto(q.ORIGIN+"/documentos")
    q.wait_nav(page)
    expect(page.get_by_role("heading",name="Cofre Pessoal",exact=True)).to_be_visible()
    expect(page.get_by_text("QA Documento pessoal A",exact=True)).to_be_visible(timeout=60000)
    expect(page.get_by_text("QA Documento pessoal B",exact=True)).to_have_count(0)
    search=page.get_by_role("searchbox",name="Buscar em Documentos")
    search.fill("QA sem correspondência")
    expect(page.get_by_text("Nenhum documento encontrado",exact=True)).to_be_visible()
    expect(page.get_by_role("heading",name="Cofre Pessoal",exact=True)).to_be_visible()
    search.fill("")
    expect(page.get_by_text("QA Documento pessoal A",exact=True)).to_be_visible()
    page.goto(q.ORIGIN+"/")
    q.wait_nav(page)
    choose(page,"Visualização da Home","Essencial")
    page.reload()
    q.wait_nav(page)
    selected(page,"Visualização da Home","Essencial")
    page.goto(q.ORIGIN+"/saude/medicamentos")
    q.wait_nav(page)
    choose(page,"Escolher densidade dos cartões","Conforto")
    choose(page,"Exibição dos medicamentos","Grupos")
    page.goto(q.ORIGIN+"/mais")
    q.wait_nav(page)
    expected=("minha-conta","pessoas","cofre","preferencias","notificacoes","seguranca","dados","backup","atualizacoes","cuidado","ajuda","avancadas")
    for destination in expected:
        entry=page.locator("#mais-destino-"+destination+" > [data-more-entry]")
        expect(entry).to_be_visible(timeout=60000)
        expect(entry).to_have_count(1)
    expect(page.locator("#mais-destino-pessoas > a")).to_have_attribute("href","/pessoas")
    expect(page.locator("#mais-destino-backup > a")).to_have_attribute("href","/recuperacao")
    expect(page.get_by_role("button",name="Sair da conta",exact=True)).not_to_be_visible()
    profile=page.locator("#mais-conta")
    selector=profile.get_by_role("button",name="Trocar pessoa. "+q.NAME_A,exact=True)
    expect(selector).to_be_visible()
    expect(profile.get_by_text(q.EMAIL,exact=True)).to_have_count(0)
    expect(profile.get_by_text("Perfil ativo",exact=True)).to_be_visible()
    selector.click()
    dialog=page.get_by_role("dialog",name="Pessoas")
    expect(dialog.get_by_role("button",name=q.NAME_A,exact=True)).to_have_attribute("aria-pressed","true")
    expect(dialog.get_by_role("button",name=q.NAME_B,exact=True)).to_be_visible()
    dialog.get_by_role("button",name="Fechar",exact=True).click()
    expect(dialog).not_to_be_visible()

    page.screenshot(path=str(evidence/f"mx01-index-{width}.png"),full_page=True)
    for destination,target in (("minha-conta","#mais-recurso-perfil"),("notificacoes","#mais-recurso-notificacoes"),("seguranca","#mais-recurso-biometria"),("dados","#mais-recurso-central-diagnostico"),("avancadas","#mais-recurso-manutencao")):
        page.locator("#mais-destino-"+destination+" > a").click()
        expect(page.locator(target)).to_be_visible(timeout=60000)
        expect(page.locator("#mais-workspace > [data-more-active=true]")).to_have_count(1)
        expect(page.get_by_role("searchbox",name="Buscar seção de Mais")).not_to_be_visible()
        if destination=="minha-conta":
            expect(page.get_by_role("button",name="Sair da conta",exact=True)).to_be_visible()
        if destination=="avancadas":
            expect(page.get_by_text("Limpar dados locais",exact=True)).not_to_be_visible()
        page.screenshot(path=str(evidence/f"mx01-{destination}-{width}.png"),full_page=True)
        page.get_by_role("link",name="Voltar para Mais",exact=True).click()
        expect(page.get_by_role("searchbox",name="Buscar seção de Mais")).to_be_visible()
    page.goto(q.ORIGIN+"/mais#mais-destino-preferencias")
    q.wait_nav(page)
    panel=page.get_by_role("region",name="Aparência e experiência",exact=True)
    expect(panel).to_be_visible(timeout=60000)
    expect(page.locator("#mais-preferencias")).to_have_js_property("open",True)
    page.get_by_role("link",name="Voltar para Mais",exact=True).click()
    expect(page.get_by_role("searchbox",name="Buscar seção de Mais")).to_be_visible()
    page.locator("#mais-destino-preferencias > a").click()
    expect(panel).to_be_visible(timeout=60000)
    page.reload()
    q.wait_nav(page)
    expect(panel).to_be_visible(timeout=60000)
    expect(page.locator("#mais-preferencias")).to_have_js_property("open",True)
    selected(panel,"Visualização da Home","Essencial")
    selected(panel,"Escolher densidade dos cartões","Conforto")
    selected(panel,"Exibição dos medicamentos","Grupos")
    choose(panel,"Visualização da Home","Completo")
    choose(panel,"Escolher densidade dos cartões","Compactos")
    choose(panel,"Exibição dos medicamentos","Lista")
    page.screenshot(path=str(evidence/f"more-{width}.png"),full_page=True)
    page.goto(q.ORIGIN+"/saude/medicamentos")
    q.wait_nav(page)
    selected(page,"Escolher densidade dos cartões","Compactos")
    selected(page,"Exibição dos medicamentos","Lista")
    page.reload()
    q.wait_nav(page)
    selected(page,"Escolher densidade dos cartões","Compactos")
    selected(page,"Exibição dos medicamentos","Lista")
    page.goto(q.ORIGIN+"/")
    q.wait_nav(page)
    selected(page,"Visualização da Home","Completo")
    choose(page,"Visualização da Home","Essencial")
    page.evaluate("window.dispatchEvent(new Event('vault:home:request-complete'))")
    expect(page.get_by_text("Organização aberta temporariamente.",exact=True)).to_be_visible()
    selected(page,"Visualização da Home","Essencial")
    page.reload()
    q.wait_nav(page)
    selected(page,"Visualização da Home","Essencial")
    expect(page.get_by_text("Organização aberta temporariamente.",exact=True)).to_have_count(0)
    return {"quick_to_more":"PASS","more_to_quick":"PASS","restart":"PASS","temporary_home":"PASS","document_scope_and_search":"PASS","mx01_destinations":"PASS"}
def main():
    ap=argparse.ArgumentParser();ap.add_argument("--out",type=Path,required=True);ap.add_argument("--evidence",type=Path,required=True);ap.add_argument("--sha",required=True);args=ap.parse_args()
    args.evidence.mkdir(parents=True,exist_ok=True);q.ROOT=args.out.resolve()
    h.fixtures(datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat())
    for n,person,label in ((91,q.PERSON_A,"A"),(92,q.PERSON_B,"B")):
        q.TABLES["documents"].append({"id":h.uid(6,n),"user_id":q.USER,"person_id":person,"category_id":"pessoal","type":"rg","title":"QA Documento pessoal "+label,"metadata":{},"attachments":[],"is_favorite":False,"created_at":q.NOW,"updated_at":q.NOW,"synced":True})
    server=q.ThreadingHTTPServer(("127.0.0.1",8765),q.Server);threading.Thread(target=server.serve_forever,daemon=True).start()
    result={"sha":args.sha,"synthetic":True,"widths":{},"limitations":["Synthetic loopback authority; local restart and UI sharing only, not actual hosted ACK or physical Android."]}
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(headless=True)
            for width in (320,360,390,430):
                ctx=q.new_context(browser,width);page=ctx.new_page()
                try:result["widths"][str(width)]=run(page,args.evidence,width)
                except Exception as e:
                    traceback.print_exc();result["widths"][str(width)]={"status":"FAIL","error":str(e)}
                    page.screenshot(path=str(args.evidence/f"failure-{width}.png"),full_page=True)
                finally:ctx.close()
            browser.close()
    finally:
        server.shutdown()
        (args.evidence/"preferences.json").write_text(json.dumps(result,ensure_ascii=False,indent=2))
    assert len(result["widths"])==4 and all(all(r.get(k)=="PASS" for k in ("quick_to_more","more_to_quick","restart","temporary_home","document_scope_and_search","mx01_destinations")) for r in result["widths"].values()),"Preferences browser gate failed"
    print("ONE_VAULT_PREFERENCES_CHROMIUM_PASS")
if __name__=="__main__":main()
