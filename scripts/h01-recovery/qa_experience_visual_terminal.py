#!/usr/bin/env python3
"""Real exported application, isolated synthetic browser; no product changes.
Evidence only: geometry and behavior do not equal owner visual/native approval."""
import argparse,json,threading,traceback,time
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright,expect
import qa_browser as q
import qa_h01_h04 as h
import qa_h01_recovery as x

def check(value,message):
    if not value:raise AssertionError(message)

def capture(p,d,name,full=False):
    check(p.url.startswith(q.ORIGIN+"/"),"non-lab route")
    check(p.evaluate("document.documentElement.scrollWidth<=innerWidth+2"),name+" horizontal overflow")
    p.wait_for_timeout(350)
    p.screenshot(path=str(d/(name+".png")),full_page=full,animations="disabled")
    return name+".png"

def go(p,path):
    p.goto(q.ORIGIN+path)
    q.wait_nav(p)

def more(p,d):
    go(p,"/mais")
    profile=p.locator("#mais-conta")
    expect(profile.get_by_text("Perfil ativo",exact=True)).to_be_visible()
    expect(profile.get_by_role("button",name="Trocar pessoa. "+q.NAME_A,exact=True)).to_be_visible()
    entries=p.locator("#mais-workspace > article > [data-more-entry]")
    expect(entries).to_have_count(12)
    styles=entries.evaluate_all("""els=>els.map(e=>{const icon=e.querySelector('svg'),tile=icon?.parentElement;return {label:e.innerText,color:icon&&getComputedStyle(icon).color,background:tile&&getComputedStyle(tile).backgroundColor,geometry:e.getBoundingClientRect().height}})""")
    check(len(set(v["color"] for v in styles))>=4,"semantic icons flattened")
    check(all(v["geometry"]>=43 and v["background"] not in (None,"rgba(0, 0, 0, 0)") for v in styles),"icon tile or touch geometry missing")
    capture(p,d,"MX01-index",True)
    profile.get_by_role("button",name="Trocar pessoa. "+q.NAME_A,exact=True).click()
    dialog=p.get_by_role("dialog",name="Pessoas")
    expect(dialog.get_by_role("button",name=q.NAME_B,exact=True)).to_be_visible()
    capture(p,d,"MX01-R2-person-selector")
    dialog.get_by_role("button",name="Fechar",exact=True).click()
    expect(dialog).not_to_be_visible()
    expect(profile.get_by_role("button",name="Trocar pessoa. "+q.NAME_A,exact=True)).to_be_focused()
    p.locator("#mais-destino-dados > a").click()
    expect(p.locator("#mais-recurso-central-diagnostico")).to_be_visible()
    capture(p,d,"MX01-data",True)
    p.get_by_role("link",name="Voltar para Mais",exact=True).click()
    expect(p.get_by_role("searchbox",name="Buscar seção de Mais")).to_be_visible()
    return {"status":"PASS","semantic_icons":styles}

def today(p,d):
    go(p,"/hoje")
    rail=p.get_by_role("navigation",name="Áreas do dia")
    expect(rail).to_be_visible(timeout=60000)
    expect(p.locator('[data-temporal-authority="today"]')).to_be_visible(timeout=60000)
    for name in ("doses","agenda","cuidado","diário","brain"):
        control=rail.get_by_role("button",name="Ir para "+name,exact=True)
        control.click()
        expect(control).to_have_attribute("aria-current","location")
        expect(p.locator("[data-today-areas] > details[open]")).to_have_count(1)
        capture(p,d,"HJ01-"+name.replace("á","a"),True)
    rail.get_by_role("button",name="Ir para doses",exact=True).click()
    group=p.get_by_role("group",name="Filtrar doses",exact=True)
    for label in ("Pendentes","Próximas"):
        b=group.get_by_role("button",name=label,exact=True)
        b.click()
        expect(b).to_have_attribute("aria-pressed","true")
        capture(p,d,"HJ01-"+label,True)
    group.get_by_role("button",name="Período",exact=True).click()
    sheet=p.get_by_role("dialog",name="Histórico de doses")
    expect(sheet).to_be_visible()
    capture(p,d,"HJ01-history-sheet")
    p.keyboard.press("Escape")
    expect(sheet).not_to_be_visible()
    p.get_by_role("button",name="Dia anterior",exact=True).click()
    expect(p.locator('[data-temporal-authority="today"]')).to_have_count(0)
    expect(p.get_by_role("button",name="Voltar para hoje",exact=True)).to_be_visible()
    capture(p,d,"HJ01-previous",True)
    p.get_by_role("button",name="Voltar para hoje",exact=True).click()
    expect(p.locator('[data-temporal-authority="today"]')).to_be_visible()
    return {"status":"PASS","states":"five areas, pending, upcoming, history, previous and return"}

def search(p,d):
    go(p,"/")
    launch=p.get_by_role("button",name="Buscar no VAULT",exact=True)
    expect(launch).to_be_visible(timeout=60000)
    launch.click()
    sheet=p.get_by_role("dialog",name="Buscar no VAULT",exact=True)
    expect(sheet).to_be_visible()
    field=sheet.get_by_role("searchbox",name="Pesquisar ou escrever um comando",exact=True)
    expect(field).to_be_focused()
    capture(p,d,"SR01-commands")
    field.fill("QA")
    expect(sheet.get_by_role("list",name="Resultados da busca")).to_be_visible(timeout=60000)
    capture(p,d,"SR01-results")
    field.fill("QA-NO-MATCH-8319992D")
    expect(sheet.get_by_text("Nenhum resultado",exact=True)).to_be_visible(timeout=60000)
    expect(sheet.get_by_role("button",name="Limpar busca e filtros",exact=True)).to_be_visible()
    capture(p,d,"SR01-empty")
    sheet.get_by_role("button",name="Fechar busca",exact=True).click()
    expect(sheet).not_to_be_visible()
    expect(launch).to_be_focused()
    go(p,"/documentos")
    expect(p.get_by_text("QA Documento pessoal A",exact=True)).to_be_visible(timeout=60000)
    capture(p,d,"UX09-UX10-loaded",True)
    local=p.get_by_role("searchbox",name="Buscar em Documentos",exact=True)
    local.fill("QA-NO-MATCH-8319992D")
    expect(p.get_by_text("Nenhum documento encontrado",exact=True)).to_be_visible()
    expect(p.get_by_role("heading",name="Cofre Pessoal",exact=True)).to_be_visible()
    capture(p,d,"SR01-UX10-local-empty",True)
    local.fill("")
    expect(p.get_by_text("QA Documento pessoal A",exact=True)).to_be_visible()
    filters=p.locator("#p5-toggle-filtros")
    filters.click()
    dialog=p.get_by_role("dialog",name="Filtros",exact=True)
    expect(dialog).to_be_visible()
    capture(p,d,"FT01-sheet")
    dialog.get_by_role("button",name="Aplicar filtros",exact=True).click()
    expect(dialog).not_to_be_visible()
    expect(filters).to_be_focused()
    return {"status":"PASS","states":"global/local search, results/empty, filter apply and focus"}

def form(p,d,doc_id):
    p.goto(q.ORIGIN+"/documentos/editar?id="+doc_id)
    title=p.get_by_role("textbox",name="Título *",exact=True)
    expect(title).to_have_value("QA Documento pessoal A",timeout=60000)
    save=p.get_by_role("button",name="Salvar alterações",exact=True)
    expect(save).to_be_enabled()
    capture(p,d,"FM01-normal",True)
    title.fill("")
    save.click()
    expect(p.get_by_text("Título é obrigatório",exact=True)).to_be_visible()
    expect(title).to_be_focused()
    expect(title).to_have_attribute("aria-invalid","true")
    capture(p,d,"FM01-validation",True)
    title.fill("QA Documento pessoal editado")
    # Force a real local persistence failure in the browser, not a fabricated toast.
    p.evaluate("""()=>{if(location.origin!=='http://127.0.0.1:8765')throw Error('nonlab');window.__qaOriginalPut=IDBObjectStore.prototype.put;IDBObjectStore.prototype.put=function(...args){if(this.name==='documents')throw new DOMException('QA controlled local transaction failure','QuotaExceededError');return window.__qaOriginalPut.apply(this,args)}}""")
    try:
        save.click()
        alert=p.get_by_role("alert").filter(has_text="Falha na operação")
        expect(alert).to_be_visible(timeout=30000)
        expect(title).to_have_value("QA Documento pessoal editado")
        capture(p,d,"TO01-FM01-error")
        detail=alert.locator("..").get_by_role("button",name="Detalhes",exact=True)
        detail.click()
        dialog=p.get_by_role("dialog",name="Não foi possível concluir",exact=True)
        expect(dialog).to_be_visible()
        expect(dialog.get_by_text("O que aconteceu?",exact=True)).to_be_visible()
        expect(dialog).to_contain_text("O formulário continua preenchido")
        expect(dialog).not_to_contain_text("QuotaExceededError")
        expect(dialog).not_to_contain_text("QA controlled local transaction failure")
        capture(p,d,"TO02-error-details")
        dialog.get_by_role("button",name="Entendi",exact=True).click()
        expect(dialog).not_to_be_visible()
    finally:
        p.evaluate("()=>{if(window.__qaOriginalPut){IDBObjectStore.prototype.put=window.__qaOriginalPut;delete window.__qaOriginalPut}}")
    # Retry via the actual local writer; never equate a local toast with remote ACK.
    expect(title).to_have_value("QA Documento pessoal editado")
    expect(save).to_be_enabled()
    save.click()
    toast=p.get_by_role("status").filter(has_text="Documento atualizado")
    expect(toast).to_be_visible(timeout=30000)
    old_error=p.get_by_role("alert").filter(has_text="Falha na operação")
    try:
        expect(old_error).to_have_count(0,timeout=10000)
    except Exception:
        # Preserve sanitized diagnostic geometry without weakening the assertion.
        diagnostic={"alerts":old_error.evaluate_all("""els=>els.map(e=>({text:e.textContent,html:e.outerHTML,opacity:getComputedStyle(e).opacity,parentOpacity:getComputedStyle(e.parentElement).opacity,grandparentOpacity:getComputedStyle(e.parentElement.parentElement).opacity,hidden:e.closest('[aria-hidden=true]')!==null,geometry:e.getBoundingClientRect().toJSON()}))""")}
        # The test fixture is synthetic; identify the actual residual operation, not just a generic alert.
        try:
            old_error.first.locator("..").get_by_role("button",name="Detalhes",exact=True).click(timeout=3000)
            remaining=p.get_by_role("dialog",name="Não foi possível concluir",exact=True)
            expect(remaining).to_be_visible(timeout=3000)
            diagnostic["remaining_details"]=remaining.inner_text()
        except Exception as ex:
            diagnostic["details_error"]=str(ex)
        (d/"retry-alert-diagnostic.json").write_text(json.dumps(diagnostic,indent=2,ensure_ascii=False))
        raise
    capture(p,d,"TO01-success")
    expect(p).to_have_url(q.re.compile(q.re.escape(q.ORIGIN+"/documentos/detalhes")+"[?]"),timeout=30000)
    return {"status":"PASS","states":"field validation/focus, controlled IDB failure, retained fields, error drawer and actual local retry"}

def main():
    a=argparse.ArgumentParser()
    a.add_argument("--out",type=Path,required=True);a.add_argument("--evidence",type=Path,required=True);a.add_argument("--sha",required=True)
    args=a.parse_args();args.evidence.mkdir(parents=True,exist_ok=True);q.ROOT=args.out.resolve()
    check((q.ROOT/"index.html").is_file(),"missing real static export")
    today_date=datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat()
    x.fixtures(today_date);x.AUTH_MODE="premium"
    doc_id=h.uid(6,991)
    q.TABLES["documents"].append({"id":doc_id,"user_id":q.USER,"person_id":q.PERSON_A,"category_id":"pessoal","type":"outro","title":"QA Documento pessoal A","metadata":{},"attachments":[],"is_favorite":False,"created_at":q.NOW,"updated_at":q.NOW,"synced":True})
    server=q.ThreadingHTTPServer(("127.0.0.1",8765),x.Server);threading.Thread(target=server.serve_forever,daemon=True).start()
    report={"sha":args.sha,"synthetic":True,"cases":{},"limitations":["Actual app export, controlled synthetic transport; root font simulation not native font scale.","Screenshots and interaction assertions do not establish all visual approval. Startup transient and all toast variants still need individual observation; no manufactured state.","No production writes or credential disclosure."]}
    try:
      with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        for width in (320,360,390,430):
          for scale in (100,125):
            key=f"{width}-{scale}";d=args.evidence/key;d.mkdir(exist_ok=True)
            result={};report["cases"][key]=result
            ctx=q.new_context(browser,width)
            # Apply the real browser font-size preference before each navigation.
            ctx.add_init_script("""(()=>{const apply=()=>{if(document.documentElement)document.documentElement.style.fontSize='"""+str(scale)+"""%'};apply();new MutationObserver(apply).observe(document,{childList:true});document.addEventListener('DOMContentLoaded',apply)})()""")
            p=ctx.new_page()
            try:
              # Preserve the same synthetic wall date but do not virtualize animation frames or timers.
              p.clock.set_fixed_time(datetime.fromisoformat(today_date+"T12:00:00").replace(tzinfo=ZoneInfo("America/Sao_Paulo")))
              q.login(p);h.seed_fixture(p);x.seed_device(p)
              for name,action in (("MX01",lambda:more(p,d)),("HJ01",lambda:today(p,d)),("SR01_FT01_UX09_UX10",lambda:search(p,d)),("FM01_TO01_TO02",lambda:form(p,d,doc_id))):
                try:result[name]=action()
                except Exception as e:
                  traceback.print_exc();result[name]={"status":"FAIL","error":str(e)}
                  p.screenshot(path=str(d/(name+"-failure.png")),full_page=True,animations="disabled")
              # Observational startup capture; absence is not fabricated into PASS.
              p.goto(q.ORIGIN+"/",wait_until="domcontentloaded")
              startup=p.get_by_text("Preparando seu espaço",exact=True)
              try:
                expect(startup).to_be_visible(timeout=2500);capture(p,d,"UX08-startup");result["UX08"]={"status":"OBSERVED"}
              except Exception:result["UX08"]={"status":"NOT_OBSERVED"}
              q.wait_nav(p)
            except Exception as e:
              traceback.print_exc();result["setup"]={"status":"FAIL","error":str(e)}
            finally:ctx.close()
            (args.evidence/"visual.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
        browser.close()
    finally:server.shutdown()
    check(len(report["cases"])==8,"incomplete matrix")
    check(all(all(cell.get(k,{}).get("status")=="PASS" for k in ("MX01","HJ01","SR01_FT01_UX09_UX10","FM01_TO01_TO02")) for cell in report["cases"].values()),"supplemental visual interaction failures")
    print("XVI_TERMINAL_VISUAL_INTERACTIONS_PASS; startup observational only; manual cotejo required")
if __name__=="__main__":main()
