"""Exact R6 supplemental browser proof: only synthetic loopback, no clinical write."""
import json, os, re, threading, traceback
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import qa_browser as q
import qa_h01_recovery as h

out=Path(os.environ["QA_EVIDENCE"]);out.mkdir(parents=True,exist_ok=True)
q.ROOT=Path("out").resolve()
day=datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat()
tomorrow=(datetime.fromisoformat(day)+timedelta(days=1)).date().isoformat()
yesterday=(datetime.fromisoformat(day)-timedelta(days=1)).date().isoformat()
meds=h.fixtures(day)
name="QAMedicamentoSintetico"*5
concentration="125microgramasPorMililitro"*3
meds["long"].update(nome=name,dosagem=concentration,estoque_horarios=["00:01","23:59"])
own=dict(user_id=q.USER,person_id=q.PERSON_A,created_at=q.NOW,updated_at=q.NOW,synced=True)
q.TABLES["consultas"]=[dict(own,id="76000000-0000-4000-8000-000000000001",data=day,status="agendada",especialidade="QA Consulta Alfa",horario="14:00"),dict(own,id="76000000-0000-4000-8000-000000000002",person_id=q.PERSON_B,data=day,status="agendada",especialidade="QA Consulta Beta",horario="15:00")]
q.TABLES["exames"]=[dict(own,id="76000000-0000-4000-8000-000000000003",data=tomorrow,nome="QA Exame Alfa")]
server=q.ThreadingHTTPServer(("127.0.0.1",8765),h.Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
results=[]
expected=["hoje-doses","hoje-agenda","hoje-cuidado","hoje-diario","hoje-brain"]
def check(label,fn,p):
    row={"check":label,"status":"FAIL"}
    try: row["details"]=fn();row["status"]="PASS"
    except Exception as e:
        row["error"]=str(e)[:3000];row["url"]=p.url;traceback.print_exc()
        try:p.screenshot(path=str(out/(label+"-failure.png")),timeout=10000)
        except Exception:pass
    results.append(row);print(json.dumps(row,ensure_ascii=False),flush=True)
def goto_today(p):
    p.goto(q.ORIGIN+"/hoje")
    q.path_is(p,"/hoje")
    q.wait_nav(p)
    areas=p.get_by_role("region",name="Áreas de Hoje")
    expect(areas).to_be_visible(timeout=45000)
    expect(p.locator('[aria-label="Abrindo o Vault"]')).to_have_count(0,timeout=45000)
    return areas
def font(p,n):
    p.evaluate("n=>document.documentElement.style.fontSize=n+'%'",n)
def assert_no_horizontal(p):
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+2"),"horizontal overflow"
def measure_today(p,mode,width,scale):
    p.set_viewport_size({"width":width,"height":844})
    areas=goto_today(p)
    p.evaluate("Object.keys(sessionStorage).filter(key=>key.startsWith('vault:ui360:today:')).forEach(key=>sessionStorage.removeItem(key))")
    p.reload(wait_until="domcontentloaded")
    expect(areas).to_be_visible(timeout=45000)
    font(p,scale)
    drawers=areas.locator(":scope > details[id]")
    assert drawers.evaluate_all("es=>es.map(e=>e.id)")==expected
    rail=p.get_by_role("navigation",name="Ir para uma parte do dia")
    expect(p.locator('[aria-label="Abrindo o Vault"]')).to_have_count(0,timeout=45000)
    # Wait for the authenticated routine fixture; assert automatic policy on a clean navigation.
    # A completed or empty day is not required to expand doses.
    expect(drawers.first).to_have_attribute("open","",timeout=45000)
    assert drawers.evaluate_all("es=>es.filter(e=>e.open).map(e=>e.id)")==["hoje-doses"]
    assert_no_horizontal(p)
    for i in range(5):
        summary=drawers.nth(i).locator("summary").first
        assert summary.bounding_box()["height"]>=44
    p.screenshot(path=str(out/f"today-{mode}-{width}-{scale}.png"),animations="disabled")
    first=drawers.first.locator("summary").first
    first.focus();p.keyboard.press("Enter")
    assert not drawers.first.evaluate("e=>e.open")
    first.focus();p.keyboard.press("Enter")
    expect(rail).to_be_visible()
    assert drawers.first.evaluate("e=>e.open")
    expect(p.get_by_role("heading",name="Central de Doses",exact=True)).to_have_count(int(mode=="premium"))
    for key,label in zip(expected,("doses","agenda","cuidado","diário","brain")):
        rail.get_by_role("button",name="Ir para "+label,exact=True).click()
        target=p.locator("#"+key)
        expect(target).to_be_focused()
        assert target.evaluate("e=>e.open")
        assert_no_horizontal(p)
    if mode=="premium":
        rail.get_by_role("button",name="Ir para doses",exact=True).click()
        filt=p.get_by_role("group",name="Filtrar doses")
        filt.get_by_role("button",name="Próximas",exact=True).click()
        card=p.locator(".vault-dose-card").filter(has_text=name).first
        expect(card).to_be_visible(timeout=15000)
        identity=card.get_by_role("button",name=name,exact=True)
        assert identity.evaluate("e=>e.offsetHeight>=44 && e.firstElementChild.scrollWidth<=e.firstElementChild.clientWidth+1")
        expect(card.get_by_text(concentration,exact=False).first).to_be_visible()
        p.screenshot(path=str(out/f"center-{width}-{scale}.png"),animations="disabled")
        cta=p.get_by_role("button",name="Registrar dose ocorrida / SOS",exact=True)
        cta.scroll_into_view_if_needed();cta.click(trial=True)
        assert cta.bounding_box()["height"]>=44
    p.reload(wait_until="domcontentloaded")
    expect(areas).to_be_visible(timeout=45000)
    expect(rail).to_be_visible(timeout=45000)
    assert drawers.first.evaluate("e=>e.open")
    if width==320 and scale==100:
        first=drawers.first.locator("summary").first
        first.focus();p.keyboard.press("Enter")
        expect(drawers.first).not_to_have_attribute("open","")
        p.reload(wait_until="domcontentloaded")
        expect(areas).to_be_visible(timeout=45000)
        expect(p.locator('[aria-label="Abrindo o Vault"]')).to_have_count(0,timeout=45000)
        expect(drawers.first).not_to_have_attribute("open","")
        expect(rail.get_by_role("button",name="Ir para doses",exact=True)).to_be_visible()
    return {"mode":mode,"width":width,"font":scale,"order":expected}
def more(p):
    p.set_viewport_size({"width":390,"height":844})
    p.goto(q.ORIGIN+"/mais");q.wait_nav(p)
    search=p.get_by_role("searchbox",name="Buscar seção de Mais")
    expect(search).to_be_visible(timeout=45000)
    expect(p.locator('[aria-label="Abrindo o Vault"]')).to_have_count(0,timeout=45000)
    for term,label,ident in [("digital","Biometria","biometria"),("backup","Segurança e recuperação","backup"),("aparencia","Tema do Vault","tema"),("planilha","Exportar dados","exportar")]:
        search.fill(term)
        p.get_by_role("navigation",name="Seções de Mais").get_by_role("link",name=re.compile(label)).click()
        target=p.locator("#mais-recurso-"+ident)
        expect(target).to_be_visible();expect(target).to_be_focused()
    search.fill("")
    area=p.locator("#mais-atualizacoes")
    expect(area.locator("summary").first).to_be_visible()
    assert p.locator("#mais-conta").evaluate("e=>e.getBoundingClientRect().top < document.querySelector(\'nav[aria-label=\\\"Seções de Mais\\\"]\').getBoundingClientRect().top")
    assert p.get_by_role("navigation",name="Seções de Mais").get_by_role("link").count()==0
    area.locator("summary").first.click()
    assert area.evaluate("e=>e.open")
    updates=area.locator("#vault-updates-r4")
    expect(updates).to_be_visible()
    assert updates.evaluate("e=>!e.parentElement.closest('#mais-dados')")
    if not updates.evaluate("e=>e.open"):updates.locator("summary").first.click()
    assert updates.evaluate("e=>e.open")
    expect(updates.locator(":scope > div").first).to_be_visible()
    for width in (320,360,390,430):
        p.set_viewport_size({"width":width,"height":844})
        font(p,125);assert_no_horizontal(p)
        p.evaluate("window.scrollTo(0,document.documentElement.scrollHeight)")
        p.screenshot(path=str(out/f"more-tail-{width}.png"),animations="disabled")
    return {"searchAndFocus":4,"updates":"separate"}
def scope(p,profile):
    areas=goto_today(p)
    first=areas.locator("#hoje-doses summary").first
    if not areas.locator("#hoje-doses").evaluate("e=>e.open"):first.click()
    rail=p.get_by_role("navigation",name="Ir para uma parte do dia")
    rail.get_by_role("button",name="Ir para cuidado",exact=True).click()
    ctx=p.get_by_text("Contexto do cuidado",exact=True).locator("xpath=ancestor::details[1]")
    if not ctx.evaluate("e=>e.open"):ctx.locator("summary").first.click()
    ctx.locator("details").evaluate_all("es=>es.forEach(e=>e.open=true)")
    name="QA Consulta Alfa" if profile==q.NAME_A else "QA Consulta Beta"
    foreign="QA Consulta Beta" if profile==q.NAME_A else "QA Consulta Alfa"
    expect(ctx.get_by_text(name,exact=True)).to_be_visible(timeout=20000)
    expect(ctx.get_by_text(foreign,exact=True)).to_have_count(0)
    expect(ctx.get_by_text("QA Exame Alfa",exact=True)).to_have_count(0)
    if profile==q.NAME_A:
        p.get_by_role("button",name="Próximo dia",exact=True).click()
        rail.get_by_role("button",name="Ir para cuidado",exact=True).click()
        if not ctx.evaluate("e=>e.open"):ctx.locator("summary").first.click()
        ctx.locator("details").evaluate_all("es=>es.forEach(e=>e.open=true)")
        expect(ctx.get_by_text("QA Exame Alfa",exact=True)).to_be_visible(timeout=20000)
        expect(ctx.get_by_text(name,exact=True)).to_have_count(0)
    p.screenshot(path=str(out/("scope-"+("a" if profile==q.NAME_A else "b")+".png")),animations="disabled")
    return {"person":profile,"dateIsolation":True}
def today_fab(p):
    p.set_viewport_size({"width":390,"height":844})
    areas=goto_today(p)
    font(p,125)
    doses=areas.locator("#hoje-doses")
    expect(doses).to_have_attribute("open","",timeout=45000)
    cta=p.get_by_role("button",name="Registrar dose ocorrida / SOS",exact=True)
    expect(cta).to_be_visible()
    at_end=p.evaluate("""()=>{const e=document.scrollingElement;e.scrollTop=e.scrollHeight;
      return {scroll:e.scrollTop,max:e.scrollHeight-e.clientHeight}}""")
    assert at_end["scroll"]>0 and abs(at_end["scroll"]-at_end["max"])<=2,at_end
    p.screenshot(path=str(out/"hoje-fim-real.png"),animations="disabled")
    cta.scroll_into_view_if_needed()
    fab=p.get_by_role("button",name="Adicionar",exact=True)
    expect(fab).to_be_visible()
    bounds=cta.bounding_box();fab_bounds=fab.bounding_box()
    assert bounds and fab_bounds,(bounds,fab_bounds)
    x=max(bounds["x"],fab_bounds["x"])
    y=max(bounds["y"],fab_bounds["y"])
    overlap=min(bounds["x"]+bounds["width"],fab_bounds["x"]+fab_bounds["width"])>x and min(bounds["y"]+bounds["height"],fab_bounds["y"]+fab_bounds["height"])>y
    assert not overlap,(bounds,fab_bounds)
    p.screenshot(path=str(out/"hoje-ultimo-cta.png"),animations="disabled")
    cta.click()
    dialog=p.get_by_role("dialog")
    expect(dialog).to_be_visible()
    p.screenshot(path=str(out/"hoje-cta-aberto.png"),animations="disabled")
    dialog.get_by_role("button",name="Fechar",exact=True).click()
    expect(dialog).to_have_count(0)
    fab.click()
    sheet=p.get_by_role("dialog",name="Adicionar novo registro")
    expect(sheet).to_be_visible()
    cats=sheet.locator('[aria-controls="vault-compose-destinations"]')
    quick=sheet.get_by_role("button",name="Dose rápida",exact=True)
    for cat in cats.all():
        if quick.is_visible():break
        cat.click()
    quick.click()
    dose=p.get_by_role("dialog",name="Registrar dose")
    expect(dose).to_be_visible(timeout=40000)
    p.screenshot(path=str(out/"hoje-fab-dose-rapida.png"),animations="disabled")
    return {"end":at_end,"cta":bounds,"fab":fab_bounds,"openedBoth":True}

def more_integral(p):
    p.goto(q.ORIGIN+"/mais")
    q.wait_nav(p)
    profile=p.locator("#mais-conta")
    expect(profile).to_be_visible(timeout=45000)
    p.screenshot(path=str(out/"mais-natural-integral.png"),full_page=True,animations="disabled")
    workspace=p.locator("#mais-workspace")
    workspace.locator("details").evaluate_all("nodes=>nodes.forEach(node=>node.open=true)")
    technical=workspace.locator('details[aria-label="Ferramentas avançadas de dados"] #mais-recurso-diagnostico')
    expect(technical).to_have_count(0)
    expect(workspace.locator('details[aria-label="Ferramentas avançadas de dados"]')).to_be_visible()
    p.screenshot(path=str(out/"mais-expandido-integral.png"),full_page=True,animations="disabled")
    return {"profile":True,"advancedTools":True,"diagnosticDeniedForNonOwner":True}

def history_identity(p):
    areas=goto_today(p)
    expect(areas.locator("#hoje-doses")).to_have_attribute("open","",timeout=45000)
    p.get_by_role("group",name="Filtrar doses").get_by_role("button",name="Histórico",exact=True).click()
    p.get_by_role("button",name=re.compile(r"^Todos os medicamentos")).click()
    picker=p.get_by_role("dialog",name="Filtrar histórico")
    expect(picker).to_be_visible()
    option=picker.get_by_role("button",name=re.compile(re.escape(meds["taken"]["nome"])))
    expect(option).to_be_visible(timeout=20000)
    expect(option.locator("small")).to_have_text(meds["taken"]["dosagem"])
    assert option.locator("svg,img").count()>0
    p.screenshot(path=str(out/"historico-identidade.png"),animations="disabled")
    option.click()
    expect(option).to_have_attribute("aria-pressed","true")
    picker.get_by_role("button",name="Ver histórico filtrado").click()
    expect(picker).to_have_count(0)
    return {"selected":meds["taken"]["nome"],"concentration":meds["taken"]["dosagem"]}

try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        h.AUTH_MODE="premium"
        for name,fn in [("hoje-fab-390-125",today_fab),("mais-integral",more_integral),("historico-identidade",history_identity)]:
            context=q.new_context(browser,390)
            p=context.new_page()
            p.emulate_media(reduced_motion="reduce")
            def run():
                q.login(p)
                h.seed_device(p)
                return fn(p)
            check(name,run,p)
            context.close()
        browser.close()
finally:
    server.shutdown()
    (out/"residual-results.json").write_text(json.dumps({"candidate":os.environ["CANDIDATE_SHA"],"cases":results,"nativeQA":"NOT_RUN"},ensure_ascii=False,indent=2))
assert len(results)==3 and all(row["status"]=="PASS" for row in results)
