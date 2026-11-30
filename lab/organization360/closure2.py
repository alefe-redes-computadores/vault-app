import json, os, re, threading, traceback
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import qa_browser as q
import qa_h01_h04 as h
import qa_h01_recovery as g

out=Path(os.environ["QA_EVIDENCE"]);out.mkdir(parents=True,exist_ok=True)
q.ROOT=Path("out").resolve()
day=datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat()
meds=g.fixtures(day)
meds["normal"]["estoque_horarios"]=["00:01"]
# Synthetic records only. Test original persisted status, not elapsed dates.
historical=[]
for n,name,kind,reason in [(910,"QA HISTORICO CONTINUO","continuo","Suspensão registrada para revisão"),(911,"QA HISTORICO SOS","sos","Encerramento informado no cadastro")]:
    m=q.med(h.uid(3,n),q.PERSON_A,name)
    m.update(status="descontinuado",tipo_uso=kind,data_descontinuacao=day,motivo_descontinuacao=reason,tratamento_ids=[q.TREAT_A])
    q.TABLES["medicamentos"].append(m);historical.append(m)
for n in range(920,945):
    archive=q.med(h.uid(3,n),q.PERSON_A,f"QA ARQUIVO {n}")
    archive.update(status="descontinuado",data_descontinuacao=day)
    q.TABLES["medicamentos"].append(archive)
expired=q.med(h.uid(3,912),q.PERSON_A,"QA PERIODO DECORRIDO")
expired.update(tipo_uso="temporario",status="ativo")
q.TABLES["medicamentos"].append(expired)
# The previous fixture had no declared period, so remains active for review.
# Add a separately evidenced elapsed period; it is history, not clinical closure.
elapsed=q.med(h.uid(3,915),q.PERSON_A,"QA PRAZO REAL DECORRIDO")
start=(datetime.fromisoformat(day)-timedelta(days=8)).date().isoformat()
elapsed.update(tipo_uso="temporario",status="ativo",observacoes=f"Tratamento temporário · {start} · 3 dia(s)")
q.TABLES["medicamentos"].append(elapsed)
# Exercise the real existing safety generator with invented lab-only identities and facts.
# No clinical writer invocation; this is seeded synthetic historical evidence.
brain_meds=[]
for n,name in [(913,"Zolpidem QA-ALFA"),(914,"Clonazepam QA-BETA")]:
    m=q.med(h.uid(3,n),q.PERSON_A,name)
    m.update(tipo_uso="sos",estoque_quantidade=30,estoque_unidade_medida="comprimido")
    q.TABLES["medicamentos"].append(m);brain_meds.append(m)
    at=datetime.now(ZoneInfo("America/Sao_Paulo"))-timedelta(minutes=2)
    q.TABLES["doseLogs"].append(dict(id=h.uid(7,n),user_id=q.USER,person_id=q.PERSON_A,medicamento_id=m["id"],data=at.date().isoformat(),horario=at.strftime("%H:%M"),tomado_em=at.isoformat(),dose_kind="sos",quantidade=1,created_at=q.NOW,updated_at=q.NOW,synced=True))
for t in q.TABLES["tratamentos"]:
    if t["id"]==q.TREAT_A:t["medicamento_ids"]+= [m["id"] for m in historical]
g.AUTH_MODE="premium"
results=[]
server=q.ThreadingHTTPServer(("127.0.0.1",8765),g.Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
def home(p):
    p.goto(q.ORIGIN+"/");q.wait_nav(p)
    expect(p.locator('[role="status"][aria-label="Abrindo o Vault"]')).to_have_count(0,timeout=30000)
def geometry(p):
    return p.evaluate("""()=>{const nav=document.querySelector('nav.vault-bottom-nav'),fab=document.querySelector('[data-vault-home-compose] button');return {overflow:document.documentElement.scrollWidth-innerWidth,nav:nav?.getBoundingClientRect().top,fabBottom:fab?.getBoundingClientRect().bottom,width:innerWidth,height:innerHeight}}""")
def check_home(p,width):
    home(p)
    toggle=p.locator("[data-vault-home-filter]")
    expect(toggle).to_be_visible(timeout=30000)
    org=p.locator("#home-organizacao-secao")
    expect(org).to_have_count(1)
    hero=p.locator("[data-vault-ui360-r4-routine]")
    expect(hero).to_be_visible(timeout=30000)
    if toggle.get_attribute("aria-pressed")!="true":toggle.click()
    expect(toggle).to_have_attribute("aria-pressed","true")
    expect(org).to_be_hidden()
    expect(hero).to_be_visible()
    p.screenshot(path=str(out/f"{width}-essential.png"),animations="disabled")
    toggle.click()
    expect(toggle).to_have_attribute("aria-pressed","false")
    expect(org).to_be_visible()
    expect(p.locator('#home-organizacao')).to_have_count(1)
    expect(hero).to_be_visible()
    p.reload();q.wait_nav(p)
    expect(toggle).to_have_attribute("aria-pressed","false")
    expect(org).to_be_visible()
    geo=geometry(p);assert geo["overflow"]<=2 and geo["fabBottom"]<=geo["nav"]+2,geo
    p.screenshot(path=str(out/f"{width}-complete.png"),animations="disabled")
    p.set_viewport_size({"width":768,"height":844})
    toggle.click();expect(toggle).to_have_attribute("aria-pressed","true")
    p.get_by_label("Pular para secao desta pagina").click()
    p.get_by_role("navigation",name="Atalhos internos de secoes da Home").get_by_role("button",name="Organização").click()
    expect(toggle).to_have_attribute("aria-pressed","false")
    expect(org).to_be_visible();expect(p.locator("#home-organizacao")).to_be_visible()
    p.set_viewport_size({"width":width,"height":844})
    expect(hero.get_by_text("Revisar doses pendentes",exact=False)).to_be_visible(timeout=40000)
    hero.get_by_role("button").first.click()
    review=p.get_by_role("dialog").filter(has_text="Doses para revisar")
    expect(review).to_be_visible(timeout=30000)
    p.screenshot(path=str(out/f"{width}-review.png"),animations="disabled")
    review.get_by_role("button",name="Fechar doses pendentes").click()
    expect(review).to_have_count(0)
def check_fab(p,width):
    fab=p.locator('[data-vault-home-compose] button[aria-label="Adicionar"]')
    expect(fab).to_be_visible()
    fab.click()
    sheet=p.get_by_role("dialog",name="Adicionar novo registro")
    expect(sheet).to_be_visible()
    cats=sheet.locator('[aria-controls="vault-compose-destinations"]')
    assert cats.count()>1
    expected=dict(g.FAB_MATRIX); seen=[]
    for i in range(cats.count()):
        cat=cats.nth(i);cat.click()
        expect(cat).to_have_attribute("aria-expanded","true")
        buttons=sheet.locator("#vault-compose-destinations button")
        rows=buttons.evaluate_all("""bs=>bs.map(b=>{const i=b.querySelector('div.rounded-full'),s=i&&getComputedStyle(i),r=b.getBoundingClientRect();return {label:b.innerText.trim(),cls:i?.className||'',icon:!!i?.querySelector('svg'),bg:s?.backgroundColor,border:s?.borderColor,w:r.width,h:r.height}})""")
        assert rows
        for row in rows:
            label=row["label"];tone=expected[label]
            assert label not in seen and row["icon"] and row["w"]>=44 and row["h"]>=44,row
            assert all(x in row["cls"].split() for x in (f"bg-{tone}-400/10",f"text-{tone}-300",f"border-{tone}-400/25")),row
            assert row["bg"] not in ("transparent","rgba(0, 0, 0, 0)") and row["border"] not in ("transparent","rgba(0, 0, 0, 0)"),row
            seen.append(label)
        p.screenshot(path=str(out/f"{width}-fab-group-{i}.png"),animations="disabled")
    assert set(seen)==set(expected) and len(seen)==22,seen
    sheet.get_by_role("button",name="Fechar opções de criação").click()
    expect(sheet).to_have_count(0)
    expect(fab).to_be_focused()
    fab.click();expect(sheet).to_be_visible()
    for i in range(cats.count()):
        if cats.nth(i).get_attribute("aria-expanded")!="true":cats.nth(i).click()
        if sheet.get_by_role("button",name="Dose rápida",exact=True).count():break
    sheet.get_by_role("button",name="Dose rápida",exact=True).click()
    q.path_is(p,"/hoje")
    quick=p.get_by_role("dialog",name="Registrar dose")
    expect(quick).to_be_visible(timeout=40000)
    if quick.locator('[aria-label="Unidade e movimentação"]').count()==0:
        quick.get_by_role("button",name=re.compile(re.escape(meds["normal"]["nome"]))).first.click()
    quantity=quick.locator('[aria-label="Quantidade e unidade da dose"]')
    expect(quantity.locator('[aria-label="Unidade e movimentação"]')).to_be_visible()
    plus=quantity.get_by_role("button",name="Aumentar quantidade")
    expect(plus).to_be_enabled()
    n=quantity.locator('[aria-live="polite"]').first
    old=n.inner_text();plus.click();assert n.inner_text()!=old
    unit=quantity.get_by_role("button",name="Selecionar unidade",exact=True)
    expect(unit).to_be_visible()
    unit.click()
    options=quantity.get_by_role("group",name="Opções de unidade administrada")
    expect(options).to_be_visible()
    assert options.locator('button[aria-pressed="true"]').count()==0
    unknown=options.get_by_role("button",name="Não informada",exact=True)
    unknown.click()
    expect(options).to_have_count(0)
    expect(quantity.get_by_role("button",name="Não informada",exact=True)).to_be_focused()
    p.set_viewport_size({"width":width,"height":480})
    cta=quick.get_by_role("button",name=re.compile("Registrar tomada agora|Registrar dose extra|Atualizar registro"))
    expect(cta).to_be_visible()
    cta.scroll_into_view_if_needed()
    box=cta.bounding_box();assert box and box["y"]>=0 and box["y"]+box["height"]<=482,box
    p.screenshot(path=str(out/f"{width}-quick-short.png"),animations="disabled")
    # No clinical write: discard draft by closing only.
    quick.get_by_role("button",name="Fechar",exact=True).click()
    p.screenshot(path=str(out/f"{width}-quick-close.png"),animations="disabled")
    return seen
def choose_med_filter(p,name):
    p.get_by_role("button",name="Abrir filtros de medicamentos").click()
    dlg=p.get_by_role("dialog",name="Filtros dos medicamentos")
    expect(dlg).to_be_visible()
    choices=dlg # V09 collection selector plus its visible facets
    expect(choices.get_by_role("button",name=name,exact=True)).to_have_count(1)
    choices.get_by_role("button",name=name,exact=True).click()
    expect(choices.get_by_role("button",name=name,exact=True)).to_have_attribute("aria-pressed","true")
    dlg.get_by_role("button",name="Ver medicamentos").click()
    expect(dlg).to_have_count(0)
def med_entry(p,name):
    return p.get_by_role("button",name=re.compile(r"^Abrir Gaveta (?:360|de medicamentos) de "+re.escape(name)+r"$"))
def check_m01(p,width):
    p.set_viewport_size({"width":width,"height":844})
    p.goto(q.ORIGIN+"/saude/medicamentos");q.wait_nav(p)
    expect(p.locator('[role="status"][aria-label="Abrindo o Vault"]')).to_have_count(0,timeout=30000)
    p.get_by_role("button",name="Lista",exact=True).click()
    choose_med_filter(p,"Ativos")
    expect(med_entry(p,meds["normal"]["nome"])).to_be_visible(timeout=40000)
    for m in historical+[elapsed]:expect(med_entry(p,m["nome"])).to_have_count(0)
    expect(med_entry(p,expired["nome"])).to_be_visible(timeout=30000)
    p.get_by_role("button",name="Grupos",exact=True).click()
    choose_med_filter(p,"Histórico")
    history=p.locator("#medicamentos-suspensos")
    expect(history).to_have_count(1)
    expect(history.locator("article[data-vault-medication-flow]")).to_have_count(24)
    expect(p.get_by_role("button",name="Grupos",exact=True)).to_have_attribute("aria-pressed","true")
    expect(p.get_by_role("button",name="Grupos",exact=True)).to_be_enabled()
    expect(med_entry(p,meds["normal"]["nome"])).to_have_count(0)
    history.get_by_role("button",name="Mostrar mais 4 de 28 medicamentos").click()
    expect(history.locator("article[data-vault-medication-flow]")).to_have_count(28)
    expect(med_entry(p,elapsed["nome"])).to_have_count(1)
    p.get_by_role("button",name="Lista",exact=True).click()
    expect(history.locator("article[data-vault-medication-flow]")).to_have_count(24)
    expect(p.get_by_role("button",name="Lista",exact=True)).to_have_attribute("aria-pressed","true")
    history.get_by_role("button",name="Mostrar mais 4 medicamentos").click()
    expect(history.locator("article[data-vault-medication-flow]")).to_have_count(28)
    p.get_by_role("button",name="Grupos",exact=True).click()
    expect(history.locator("article[data-vault-medication-flow]")).to_have_count(28)
    choose_med_filter(p,"Ativos")
    expect(p.get_by_role("button",name="Grupos",exact=True)).to_be_enabled()
    p.get_by_role("button",name="Pesquisar medicamentos").click()
    search=p.get_by_role("searchbox",name="Buscar medicamento")
    search.fill("QA HISTORICO")
    expect(p.get_by_text("Nenhum medicamento encontrado",exact=True)).to_be_visible()
    choose_med_filter(p,"Histórico")
    expect(search).to_have_value("QA HISTORICO")
    expect(history).to_have_count(1)
    expect(history).to_be_visible()
    for m in historical:expect(med_entry(p,m["nome"])).to_be_visible(timeout=30000)
    expect(history.locator("article[data-vault-medication-flow]")).to_have_count(2)
    expect(history.get_by_text("Prazo decorrido, desfechos informados e cadastros descontinuados",exact=False)).to_be_visible()
    search.fill("QA ARQUIVO 944")
    expect(history.locator("article[data-vault-medication-flow]")).to_have_count(1)
    expect(med_entry(p,"QA ARQUIVO 944")).to_be_visible()
    search.fill("QA HISTORICO")
    expect(history.locator("article[data-vault-medication-flow]")).to_have_count(2)
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+2")
    p.screenshot(path=str(out/f"{width}-m01-history.png"),animations="disabled")
    expect(p.get_by_role("button",name="Grupos",exact=True)).to_have_attribute("aria-pressed","true")
    med_entry(p,historical[0]["nome"]).click()
    drawer=p.locator("[data-vault-med360-sheet]")
    expect(drawer).to_be_visible()
    expect(drawer.get_by_role("button",name=re.compile("Abrir tratamento"))).to_be_visible()
    drawer.get_by_role("button",name="Abrir detalhes completos").click()
    q.path_is(p,"/saude/medicamentos/detalhes")
    expect(p.get_by_text("Medicamento suspenso",exact=True)).to_be_visible(timeout=40000)
    expect(p.get_by_text(historical[0]["motivo_descontinuacao"],exact=True)).to_be_visible()
    p.screenshot(path=str(out/f"{width}-m01-detail.png"),animations="disabled")
    p.goto(q.ORIGIN+"/saude/medicamentos");q.wait_nav(p)
    expect(p.locator('[role="status"][aria-label="Abrindo o Vault"]')).to_have_count(0,timeout=30000)
    choose_med_filter(p,"Histórico")
    p.get_by_role("button",name="Lista",exact=True).click()
    expect(med_entry(p,historical[1]["nome"])).to_be_visible()
    choose_med_filter(p,"Ativos")
    for m in historical+[elapsed]:expect(med_entry(p,m["nome"])).to_have_count(0)
    expect(med_entry(p,expired["nome"])).to_be_visible()
def check_e10(p,width):
    p.goto(q.ORIGIN+"/inteligencia/alertas")
    q.path_is(p,"/inteligencia/alertas")
    expect(p.get_by_role("heading",name="Alertas e evidências",exact=True)).to_be_visible(timeout=60000)
    back=p.get_by_role("button",name="Voltar",exact=True)
    expect(back).to_be_visible()
    expect(back).to_be_enabled()
    expect(p.get_by_role("navigation",name="Navegação principal")).to_have_count(0)
    label="Zolpidem e outros depressores do sistema nervoso central"
    # The real ledger must be reconciled; no direct injection of a rendered result.
    expect(p.get_by_text(re.compile(re.escape(label)+r".*Clonazepam QA-BETA")).first).to_be_visible(timeout=60000)
    expect(p.get_by_text(re.compile(r"\d+ decis(?:ão|ões) para revisar agora"))).to_be_visible()
    home(p)
    section=p.locator("[data-vault-experience-brain-priority]")
    alert=section.get_by_role("button").filter(has_text=label)
    expect(alert).to_have_count(1,timeout=40000)
    title=alert.locator("strong")
    expect(title).to_contain_text("Zolpidem QA-ALFA")
    expect(title).to_contain_text("Clonazepam QA-BETA")
    expect(section.locator("button[data-brain-insight-id]")).to_have_count(min(3,section.locator("button[data-brain-insight-id]").count()))
    assert section.locator("button[data-brain-insight-id]").count()<=3
    assert p.locator("#home-brain").count()==1
    p.screenshot(path=str(out/f"{width}-e10-priority.png"),animations="disabled")
    alert.scroll_into_view_if_needed()
    summary=alert.locator("[data-home-brain-summary]")
    expect(summary).to_be_visible()
    geometry=summary.evaluate("""el=>{
        const css=getComputedStyle(el);
        return {height:el.clientHeight,content:el.scrollHeight,line:Number.parseFloat(css.lineHeight),clamp:css.webkitLineClamp};
    }""")
    assert geometry['clamp']=='2' and geometry['line']>0 and geometry['height']<=2*geometry['line']+1,geometry
    assert geometry['content']>geometry['height'],geometry
    alert.screenshot(path=str(out/f"{width}-e10-priority-card.png"),animations="disabled")
    y=p.evaluate("window.scrollY")
    alert.click()
    q.path_is(p,"/")
    explanation=p.get_by_role("dialog",name="Explicação do insight do Vault")
    expect(explanation).to_be_visible(timeout=30000)
    expect(explanation).to_contain_text("Análise atualizada")
    expect(explanation).to_contain_text("não prova que ocorreu uma reação")
    expect(explanation).to_contain_text("Clonazepam QA-BETA")
    p.screenshot(path=str(out/f"{width}-e10-modal.png"),animations="disabled")
    explanation.get_by_role("button",name="Fechar",exact=True).click()
    expect(explanation).to_have_count(0)
    expect(alert).to_be_focused()
    assert abs(p.evaluate("window.scrollY")-y)<=3
    alert.click()
    explanation.get_by_role("button",name="Ver evidências e dossiê").click()
    q.path_is(p,"/inteligencia/alertas")
    detail=p.get_by_role("dialog")
    expect(detail).to_be_visible(timeout=40000)
    expect(detail.locator("#brain-detail-title")).to_contain_text("Clonazepam QA-BETA")
    expect(detail.locator("#brain-detail-title")).to_contain_text("Zolpidem QA-ALFA")
    expect(detail).to_contain_text("não prova que ocorreu uma reação")
    expect(detail).to_contain_text("Limitações e segurança")
    p.screenshot(path=str(out/f"{width}-e10-dossier.png"),animations="disabled")
    from urllib.parse import urlparse,parse_qs
    params=parse_qs(urlparse(p.url).query)
    assert params.get("return_to")==["/"] and len(params.get("insight",[]))==1,params
    detail.get_by_role("button",name="Fechar detalhe").click()
    q.path_is(p,"/")
    expect(p.get_by_role("dialog")).to_have_count(0)
    expect(p.locator("[data-vault-experience-brain-priority]").get_by_role("button").filter(has_text=label)).to_be_focused(timeout=40000)
    assert abs(p.evaluate("window.scrollY")-y)<=3
    q.wait_nav(p)
    expect(p.locator("[data-vault-home-filter]")).to_have_attribute("aria-pressed","false")
    expect(p.locator("[data-vault-experience-brain-priority]").get_by_role("button").filter(has_text=label)).to_be_visible(timeout=40000)
    p.screenshot(path=str(out/f"{width}-e10-return.png"),animations="disabled")
def owner_diagnostic(p):
    # The server and browser are restricted to loopback. No real sign-in or credentials.
    saved=q.EMAIL
    q.EMAIL=re.search(r'EVIDENCE_OWNER_EMAIL="([^"]+)"',Path("lib/diagnostics/macro02-evidence/owner-scope.ts").read_text()).group(1)
    try:
        q.login(p)
        g.seed_device(p)
        p.goto(q.ORIGIN+"/mais")
        q.wait_nav(p)
        advanced=p.locator('details[aria-label="Ferramentas avançadas de dados"]')
        advanced.locator(":scope > summary").click()
        target=advanced.get_by_role("button",name=re.compile("Diagnóstico técnico"))
        expect(target).to_be_visible(timeout=30000)
        target.click()
        expect(target).to_have_attribute("aria-expanded","true")
        # Capture the diagnostic heading only, so no account identifier enters evidence.
        target.screenshot(path=str(out/"owner-diagnostic.png"),animations="disabled")
        return {"nestedInAdvanced":True,"expanded":True}
    finally:
        q.EMAIL=saved

def brain_overflow(p):
    home(p)
    now=datetime.now(ZoneInfo("America/Sao_Paulo")).isoformat()
    categories=["estoque","receita","uso_sos","adesao"]
    entries=[]
    for i, category in enumerate(categories):
        key=f"qa-presentation-{i}"
        med=meds[["normal","taken","ignored","long"][i]]
        entries.append(dict(key=key,person_id=q.PERSON_A,insight_id=key,family="medication",state="active",first_detected_at=now,last_detected_at=now,occurrences=1,episode=1,severity_rank=800-i,material_fingerprint=key,lane="now",snapshot=dict(kind="alert",categoria=category,titulo=f"QA Fluxo {i+1}",mensagem="Registro sintético de prova de apresentação.",urgencia="alta",confianca="alta",amostra=1,evidencias=["Registro sintético"],fontes_internas=["Fixture"],fontes_externas=[],gravidade_seguranca="importante",entidade_tipo="medicamento",entidade_id=med["id"])))
    p.evaluate("""async ({entries,uid})=>{
      const r=indexedDB.open('vault-db');
      const db=await new Promise((ok,fail)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)});
      try {await new Promise((ok,fail)=>{const tx=db.transaction('settings','readwrite'), store=tx.objectStore('settings');
        tx.oncomplete=ok;tx.onerror=()=>fail(tx.error);tx.onabort=()=>fail(tx.error);
        const query=store.index('user_id').get(uid);
        query.onsuccess=()=>{const row=query.result;if(!row){tx.abort();return;}store.put({...row,brain_v5_alert_ledger:entries});};
      });}finally{db.close();}
    }""",{"entries":entries,"uid":q.USER})
    p.reload()
    q.wait_nav(p)
    rail=p.locator("[data-vault-experience-brain-priority]")
    expect(rail.locator("[data-brain-insight-id]")).to_have_count(3,timeout=30000)
    expect(rail.get_by_role("button",name=re.compile(r"Ver mais [1-9]"))).to_be_visible()
    for category in ("estoque","receita","uso sos"):
        expect(rail.get_by_text(category,exact=True)).to_be_visible()
    first=rail.locator('[data-brain-insight-id="qa-presentation-0"]')
    first.click()
    panel=p.get_by_role("dialog")
    expect(panel.get_by_text(meds["normal"]["nome"],exact=False).first).to_be_visible()
    p.screenshot(path=str(out/"brain-identidade.png"),animations="disabled")
    panel.get_by_role("button",name="Fechar",exact=True).click()
    rail.screenshot(path=str(out/"brain-tres-mais.png"),animations="disabled")
    return {"seededLedgerRecords":4,"visible":3,"relatedEntity":True}


def sos_form(p):
    p.goto(q.ORIGIN+"/hoje?action=dose")
    q.wait_nav(p)
    quick=p.get_by_role("dialog",name="Registrar dose")
    expect(quick).to_be_visible(timeout=40000)
    target=quick.get_by_role("button",name=re.compile(re.escape(brain_meds[0]["nome"])))
    expect(target).to_be_visible()
    target.click()
    quantity=quick.locator('[aria-label="Quantidade e unidade da dose"]')
    expect(quantity).to_be_visible()
    expect(quick.get_by_text(re.compile(r"· SOS"))).to_be_visible()
    quantity.get_by_role("button",name="Aumentar quantidade",exact=True).click()
    quantity.get_by_role("button",name="Selecionar unidade",exact=True).click()
    quick.get_by_role("button",name="Não informada",exact=True).click()
    cta=quick.get_by_role("button",name=re.compile("Registrar tomada agora|Registrar dose extra|Atualizar registro"))
    expect(cta).to_be_visible()
    scroll=cta.evaluate_handle("""e=>{for(let p=e.parentElement;p;p=p.parentElement){if(p.scrollHeight>p.clientHeight+10 && /auto|scroll/.test(getComputedStyle(p).overflowY))return p;}return null;}""")
    if scroll.as_element():
        scroll.evaluate("e=>e.scrollTop=0")
    p.screenshot(path=str(out/"sos-inicio.png"),animations="disabled")
    cta.scroll_into_view_if_needed()
    p.screenshot(path=str(out/"sos-rodape.png"),animations="disabled")
    cta.click(trial=True)
    quick.get_by_role("button",name="Fechar",exact=True).click()
    expect(quick).to_have_count(0)
    return {"sosIdentity":True,"explicitUnit":True,"ctaReachable":True,"submitted":False}

def stock_dedup(p):
    zero=meds["ignored"]
    name=zero["nome"]
    continuity=p.get_by_text("Continuidade do tratamento",exact=True).locator("xpath=ancestor::section[1]")
    expect(continuity).to_be_visible(timeout=30000)
    for group in continuity.locator("details").filter(has_text=name).all():
        if not group.evaluate("e=>e.open"): group.locator(":scope > summary").click()
    expect(continuity.get_by_text(name,exact=True).first).to_be_visible(timeout=14000)
    # Compare stock-specific rows, not other signals about the same medication.
    attention=p.locator("#home-atencao")
    brain=p.locator("#home-brain")
    for section in (attention,brain):
        equivalent=section.get_by_role("button").filter(has_text=re.compile(r"sem estoque|estoque zerado",re.I)).filter(has_text=name)
        expect(equivalent).to_have_count(0)
    continuity.screenshot(path=str(out/"continuidade-sem-duplicata.png"),animations="disabled")
    p.screenshot(path=str(out/"home-sem-duplicata.png"),full_page=True,animations="disabled")
    return {"continuityPresent":True,"equivalentZeroStockElsewhere":False}

try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        for label,fn in (("sos-integral",sos_form),("estoque-sem-duplicata",stock_dedup)):
            ctx=q.new_context(browser,390)
            p=ctx.new_page()
            p.emulate_media(reduced_motion="reduce")
            row={"case":label,"status":"FAIL"}
            try:
                if label!="diagnostico-proprietario":q.login(p);g.seed_device(p);home(p)
                row["details"]=fn(p)
                row["status"]="PASS"
            except Exception as error:
                row["error"]=re.sub(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+", "[fixture]", str(error)[:2400])
                if label!="diagnostico-proprietario":
                    p.screenshot(path=str(out/(label+"-failure.png")),animations="disabled",timeout=5000)
            results.append(row)
            print(json.dumps(row,ensure_ascii=False),flush=True)
            ctx.close()
        browser.close()
finally:
    server.shutdown()
    (out/"closure-results.json").write_text(json.dumps({"candidate":os.environ["CANDIDATE_SHA"],"cases":results},ensure_ascii=False,indent=2))
assert len(results)==2 and all(row["status"]=="PASS" for row in results)
