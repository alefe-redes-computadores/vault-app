"""Exact exported product UI; loopback-only fixtures. No real account or clinical writes."""
import json, os, re, threading
from datetime import datetime
from pathlib import Path
from urllib.parse import urlsplit, parse_qs, urlencode
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright, expect
import qa_browser as q
import qa_h01_h04 as h
import qa_h01_recovery as g

out=Path(os.environ["QA_EVIDENCE"]);out.mkdir(parents=True,exist_ok=True)
q.ROOT=Path("out").resolve()
day=datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat()
meds=g.fixtures(day)
g.AUTH_MODE="premium"
med=meds["ignored"]
insight="availability-review-"+med["id"]
route="/inteligencia/alertas"
results=[]
server=q.ThreadingHTTPServer(("127.0.0.1",8765),g.Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
def open_dossier(p):
    p.goto(q.ORIGIN+route+"?"+urlencode({"insight":insight}))
    sheet=p.get_by_role("dialog").filter(has=p.locator("#brain-detail-title"))
    expect(sheet).to_be_visible(timeout=45000)
    expect(sheet.locator("#brain-detail-title")).to_contain_text(med["nome"])
    section=sheet.get_by_text("Contexto e atualidade da análise",exact=True)
    expect(section).to_be_visible(timeout=30000)
    section.click()
    expect(sheet.get_by_role("list",name="Proveniência da evidência")).to_contain_text("medication-availability")
    expect(sheet.get_by_role("list",name="Entidades com vínculo registrado")).to_contain_text(med["nome"])
    expect(sheet.get_by_text(re.compile("Última reavaliação do sinal no contexto atual:"))).to_be_visible()
    expect(sheet.get_by_text(re.compile("Última reavaliação do sinal no contexto atual:"))).not_to_contain_text("não disponível")
    expect(sheet).not_to_contain_text(q.MEDNAME_B)
    p.screenshot(path=str(out/"dossier-expanded.png"),animations="disabled")
    return sheet
def run(p):
    q.login(p);g.seed_device(p);h.seed_fixture(p)
    sheet=open_dossier(p)
    sheet.get_by_role("button",name="Abrir contexto",exact=True).click()
    q.path_is(p,"/saude/medicamentos/detalhes")
    assert parse_qs(urlsplit(p.url).query).get("id")==[med["id"]]
    p.get_by_role("button",name="Voltar",exact=True).click()
    q.path_is(p,route)
    expect(p.locator("#brain-detail-title")).to_contain_text(med["nome"],timeout=45000)
    p.get_by_role("button",name="Fechar detalhe").click()
    results.append("dossier, evidence, context navigation, return")
    p.goto(q.ORIGIN+route)
    row=p.locator("button[data-brain-central-record]").filter(has_text=med["nome"]).first
    expect(row).to_be_visible(timeout=45000)
    row.scroll_into_view_if_needed()
    y=p.evaluate("window.scrollY")
    assert y>0,"fixture must scroll before navigation"
    row.click()
    sheet=p.get_by_role("dialog").filter(has=p.locator("#brain-detail-title"))
    expect(sheet).to_be_visible()
    sheet.get_by_role("button",name="Abrir contexto",exact=True).click()
    q.path_is(p,"/saude/medicamentos/detalhes")
    p.get_by_role("button",name="Voltar",exact=True).click()
    q.path_is(p,route)
    expect(p.locator("#brain-detail-title")).to_contain_text(med["nome"],timeout=45000)
    p.get_by_role("button",name="Fechar detalhe").click()
    p.wait_for_function("(y)=>Math.abs(window.scrollY-y)<=30",arg=y,timeout=10000)
    results.append("scrolled central context return preserves position")
    p.goto(q.ORIGIN+route)
    search=p.get_by_role("textbox",name="Pesquisar na Central de Inteligência")
    expect(search).to_be_visible(timeout=30000)
    search.fill("QA MEDICAMENTO IGNORADO")
    expect(p.locator("button[data-brain-central-record]").first).to_be_visible(timeout=30000)
    p.get_by_role("button",name="Filtros").click()
    filters=p.get_by_role("dialog",name="Filtros")
    filters.get_by_role("button",name="7 dias",exact=True).click()
    filters.get_by_role("button",name=re.compile(r"^Ver [0-9]+$")).click()
    expect(p.locator("button[data-brain-central-record]").first).to_be_visible(timeout=30000)
    search.fill("QA_NO_MATCH_991337")
    expect(p.get_by_text("Nada nesta visão.",exact=True)).to_be_visible()
    expect(p.locator("button[data-brain-central-record]")).to_have_count(0)
    results.append("temporal filter and empty result")
    p.get_by_role("navigation",name="Navegação principal").get_by_role("button",name="Mais",exact=True).click()
    q.path_is(p,"/mais")
    switch=p.get_by_role("button",name=re.compile(re.escape(q.NAME_A)))
    expect(switch.first).to_be_visible(timeout=45000)
    switch.first.click()
    target=p.get_by_role("button",name=re.compile(re.escape(q.NAME_B)))
    expect(target.first).to_be_visible(timeout=20000)
    target.first.click()
    expect(p.get_by_role("button",name=re.compile(re.escape(q.NAME_B))).first).to_be_visible(timeout=20000)
    p.goto(q.ORIGIN+"/saude/medicamentos")
    expect(p.get_by_role("button",name=re.compile("Abrir (?:Gaveta 360|Gaveta de medicamentos) de "+re.escape(q.MEDNAME_B)))).to_be_visible(timeout=45000)
    expect(p.locator("body")).not_to_contain_text(med["nome"])
    p.goto(q.ORIGIN+route+"?"+urlencode({"insight":insight}))
    expect(p.get_by_role("textbox",name="Pesquisar na Central de Inteligência")).to_be_visible(timeout=45000)
    expect(p.locator("#brain-detail-title")).to_have_count(0)
    expect(p.locator("body")).not_to_contain_text(med["nome"])
    p.screenshot(path=str(out/"same-session-profile-b.png"),animations="disabled")
    results.append("same authenticated browser session: real profile switch A to B and stale deep link refused")
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        ctx=q.new_context(browser,390);p=ctx.new_page();p.emulate_media(reduced_motion="reduce")
        try:
            run(p)
            ctx.close()
            # Separate authenticated context for the other synthetic person.
            ctx=q.new_context(browser,390);p=ctx.new_page()
            q.login(p,profile=q.NAME_B)
            p.goto(q.ORIGIN+route+"?"+urlencode({"insight":insight}))
            expect(p.get_by_role("textbox",name="Pesquisar na Central de Inteligência")).to_be_visible(timeout=45000)
            expect(p.get_by_role("heading",name="Alertas e evidências")).to_be_visible()
            expect(p.locator("#brain-detail-title")).to_have_count(0)
            expect(p.locator("body")).not_to_contain_text(med["nome"])
            results.append("person B rejects person A insight")
        except Exception:
            p.screenshot(path=str(out/"failure.png"),animations="disabled",timeout=5000)
            raise
        finally:
            ctx.close();browser.close()
finally:
    server.shutdown()
    (out/"results.json").write_text(json.dumps({"passed":results,"scope":"synthetic loopback; no physical Android"},indent=2))
assert len(results)==5
