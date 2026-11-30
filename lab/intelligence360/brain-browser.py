"""Exact exported product UI; loopback-only fixtures. No real account or clinical writes."""
import json, os, re, threading
from datetime import datetime,timedelta,timezone
import time
import urllib.request, urllib.error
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
qa_consult_id=h.uid(9,1)
qa_consult={"id":qa_consult_id,"user_id":q.USER,"person_id":q.PERSON_A,"especialidade":"QA CONSULTA FUTURA","medico":"QA PROFISSIONAL","data":(datetime.fromisoformat(day)+timedelta(days=3)).date().isoformat(),"horario":"14:00","status":"agendada","medicamento_ids":[med["id"]],"created_at":q.NOW,"updated_at":q.NOW,"synced":True}
q.TABLES["consultas"]=[qa_consult]
owner={"user_id":q.USER,"person_id":q.PERSON_A,"created_at":q.NOW,"updated_at":q.NOW,"synced":True}
doc_id=h.uid(6,901)
unlinked_id=h.uid(6,902)
process_id=h.uid(7,901)
cycle_id=h.uid(7,902)
doc={**owner,"id":doc_id,"category_id":"saude","type":"receita","title":"QA RECEITA CONTEXTO DOCUMENTAL","metadata":{},"attachments":[],"is_favorite":False}
doc_other={**doc,"id":unlinked_id}
supply={"fornecimentos":[{**owner,"id":process_id,"titulo":"QA Fornecimento","origem":"farmacia_popular","status":"ativo","farmacia_id":None,"medico_id":None,"local_id":None,"protocolo":None,"renovacao_meses":None,"antecedencia_dias":30,"receita_cada_retirada":True,"observacoes":None}],
"fornecimento_ciclos":[{**owner,"id":cycle_id,"processo_id":process_id,"motivo":"inicial","documentos_pessoais_conferidos":False,"status":"preparando","inicio":None,"fim":None,"protocolado_em":None,"autorizado_em":None,"observacoes":None}],
"fornecimento_itens":[{**owner,"id":h.uid(7,903),"processo_id":process_id,"ciclo_id":cycle_id,"medicamento_id":med["id"],"dosagem":med.get("dosagem",""),"quantidade_mensal":30}],
"fornecimento_documentos":[{**owner,"id":h.uid(7,904),"processo_id":process_id,"ciclo_id":cycle_id,"document_id":doc_id,"retirada_id":None,"tipo":"receita","estado":"preenchido","entregue_em":None}]}
def seed_rows(p,rows):
    p.evaluate("""async rows=>{if(location.origin!=='http://127.0.0.1:8765')throw Error('fixture origin refused');const db=await new Promise((res,rej)=>{const r=indexedDB.open('vault-db');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});try{await new Promise((res,rej)=>{const tx=db.transaction(Object.keys(rows),'readwrite');tx.oncomplete=res;tx.onerror=()=>rej(tx.error);tx.onabort=()=>rej(tx.error);for(const [store,records] of Object.entries(rows))for(const row of records)tx.objectStore(store).put(row)})}finally{db.close()}}""",rows)
def settings_rows(p):
    return p.evaluate("""async user=>{if(location.origin!=='http://127.0.0.1:8765')throw Error('fixture origin refused');const db=await new Promise((res,rej)=>{const r=indexedDB.open('vault-db');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});try{return await new Promise((res,rej)=>{const r=db.transaction('settings','readonly').objectStore('settings').getAll();r.onsuccess=()=>res(r.result.filter(x=>x.user_id===user));r.onerror=()=>rej(r.error)})}finally{db.close()}}""",q.USER)
insight="availability-review-"+med["id"]
route="/inteligencia/alertas"
results=[]
# Model only settings writes in a shared loopback server; all clinical writes remain refused.
# Real PostgreSQL trigger behavior is certified separately by the SQL laboratory.
class IntelligenceServer(g.Server):
    def do_PATCH(self):
        url=urlsplit(self.path)
        if url.path!="/rest/v1/settings":return super().do_PATCH()
        patch=self.input_json();params=parse_qs(url.query)
        if params.get("user_id")!=["eq."+q.USER] or len(params.get("id",[]))!=1:return self.js(403,{"message":"QA settings scope refused"})
        if set(patch)-{"default_person_id","default_person_revision","updated_at","brain_v5_alert_ledger","health_intelligence_decisions","settings_ledger_cas"}:return self.js(400,{"message":"QA unsupported settings patch"})
        with q.LOCK:
            rows=q.TABLES["settings"]
            target=next((x for x in rows if x["user_id"]==q.USER and params["id"]==["eq."+x["id"]]),None)
            if not target:return self.js(200,[])
            expected=params.get("updated_at")
            if expected and expected!=["eq."+str(target.get("updated_at"))] and not(expected==["is.null"] and not target.get("updated_at")):return self.js(200,[])
            proof=patch.get("settings_ledger_cas")
            ledger_changed=any(k in patch and patch[k]!=target.get(k,[]) for k in ("brain_v5_alert_ledger","health_intelligence_decisions"))
            if proof!=(target.get("updated_at") or "null"):return self.js(409,{"message":"VAULT_SETTINGS_LEDGER_GUARD: obsolete writer; ledger not acknowledged"})
            new={**target,**patch}
            new["settings_ledger_cas"]=None
            if target.get("default_person_revision") and (not new.get("default_person_revision") or new["default_person_revision"]<=target["default_person_revision"]):
                new.update(default_person_id=target.get("default_person_id"),default_person_revision=target.get("default_person_revision"))
            if new.get("default_person_id") not in (q.PERSON_A,q.PERSON_B,None):return self.js(403,{"message":"QA foreign person"})
            prev=datetime.fromisoformat(target["updated_at"].replace("Z","+00:00")) if target.get("updated_at") else datetime(2000,1,1,tzinfo=timezone.utc)
            new["updated_at"]=max(datetime.now(timezone.utc),prev+timedelta(microseconds=1)).isoformat().replace("+00:00","Z")
            rows[rows.index(target)]=new
        return self.js(200,[new]) if "return=representation" in self.headers.get("Prefer","") else self.reply(204,b"")
    def do_POST(self):
        if urlsplit(self.path).path!="/rest/v1/settings":return super().do_POST()
        data=self.input_json()
        if not isinstance(data,dict) or data.get("user_id")!=q.USER or data.get("default_person_id") not in (q.PERSON_A,q.PERSON_B,None):return self.js(403,{"message":"QA settings scope refused"})
        with q.LOCK:
            if any(x["user_id"]==q.USER for x in q.TABLES.get("settings",[])):return self.js(409,{"message":"QA settings already exists"})
            if data.get("settings_ledger_cas")!="insert":return self.js(409,{"message":"VAULT_SETTINGS_LEDGER_GUARD: obsolete writer; ledger not acknowledged"})
            data["settings_ledger_cas"]=None
            q.TABLES.setdefault("settings",[]).append(dict(data))
        return self.js(201,[data])
server=q.ThreadingHTTPServer(("127.0.0.1",8765),IntelligenceServer)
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
def journey_key(row):
    snap=row["snapshot"]
    typ=snap.get("entidade_tipo")
    ids=sorted(set(x for x in [snap.get("entidade_id"),*(snap.get("entidade_ids") or [])] if x))
    if typ and len(ids)==1:return typ+":"+ids[0]
    if typ and len(ids)>1:return "entities:"+json.dumps([typ,*ids],separators=(",",":"),ensure_ascii=False)
    links=set(x["tipo"]+":"+x["id"] for x in snap.get("relacoes_contextuais",[]) if x.get("tipo") and x.get("id"))
    return next(iter(links)) if len(links)==1 else "signal:"+row["key"]
def diagnostic(p,label):
    rows=[a for s in settings_rows(p) for a in s.get("brain_v5_alert_ledger",[]) if a.get("person_id")==q.PERSON_A]
    visible=p.locator("button[data-brain-central-record]").evaluate_all("(nodes)=>nodes.map(n=>({id:n.dataset.brainCentralRecord,text:n.innerText}))")
    data={"url":p.url,"scroll":p.evaluate("""()=>({y:window.scrollY,height:document.documentElement.scrollHeight,viewport:innerHeight,receipt:sessionStorage.getItem("vault:brain-central-return:v1"),overflow:document.body.style.overflow})"""),"records":[{"id":a["insight_id"],"key":a["key"],"state":a["state"],"journey":journey_key(a),"title":a["snapshot"]["titulo"],"snoozed_until":a.get("snoozed_until")} for a in rows],"visible":visible,"body":p.locator("body").inner_text()[:20000]}
    (out/(label+".json")).write_text(json.dumps(data,ensure_ascii=False,indent=2))
    return rows
def run(p):
    q.login(p);g.seed_device(p);h.seed_fixture(p)
    p.evaluate("""async row=>{if(location.origin!=='http://127.0.0.1:8765')throw Error('fixture origin refused');const db=await new Promise((res,rej)=>{const r=indexedDB.open('vault-db');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});try{await new Promise((res,rej)=>{const tx=db.transaction('consultas','readwrite');tx.oncomplete=res;tx.onerror=()=>rej(tx.error);tx.objectStore('consultas').put(row)})}finally{db.close()}}""",qa_consult)
    sheet=open_dossier(p)
    sheet.get_by_role("button",name="Abrir contexto",exact=True).click()
    q.path_is(p,"/saude/medicamentos/detalhes")
    assert parse_qs(urlsplit(p.url).query).get("id")==[med["id"]]
    p.get_by_role("button",name="Voltar",exact=True).click()
    q.path_is(p,route)
    expect(p.locator("#brain-detail-title")).to_contain_text(med["nome"],timeout=45000)
    p.get_by_role("button",name="Fechar detalhe").click()
    results.append("dossier, evidence, context navigation, return")
    # Organization deep link returns to its validated external origin, whereas Central receipts restore position locally.
    p.goto(q.ORIGIN+route+"?"+urlencode({"insight":insight,"return_to":"/"}))
    expect(p.locator("#brain-detail-title")).to_contain_text(med["nome"],timeout=45000)
    p.get_by_role("button",name="Fechar detalhe").click()
    q.path_is(p,"/")
    results.append("Organization scoped deep-link close returns to Home; Central receipt remains independent")
    p.goto(q.ORIGIN+route)
    expect(p.locator("button[data-brain-central-record]").first).to_be_visible(timeout=45000)
    rows=diagnostic(p,"journey-before")
    hits=[a for a in rows if a["insight_id"]==insight]
    assert hits and all(a["state"]!="resolved" for a in hits),repr(hits)
    wanted=hits[0]
    siblings={a["insight_id"] for a in rows if journey_key(a)==journey_key(wanted) and a["state"]!="resolved"}
    assert insight in siblings
    def find_rep():
        return next((node for node in p.locator("button[data-brain-central-record]").all() if node.get_attribute("data-brain-central-record") in siblings),None)
    row=find_rep()
    while row is None:
        more=p.get_by_role("button",name=re.compile(r"^Mostrar mais \d+ ·"))
        assert more.count()==1,"No accessible representative after pagination"
        old_count=p.locator("button[data-brain-central-record]").count()
        more.click()
        p.wait_for_function("(n)=>document.querySelectorAll('button[data-brain-central-record]').length>n",arg=old_count)
        row=find_rep()
    rep=row.get_attribute("data-brain-central-record")
    row.scroll_into_view_if_needed()
    y=p.evaluate("window.scrollY")
    assert y>0,"fixture must scroll before navigation"
    row.click()
    sheet=p.get_by_role("dialog").filter(has=p.locator("#brain-detail-title"))
    expect(sheet).to_be_visible()
    if rep!=insight:
        expect(sheet.get_by_text("Sinais da mesma jornada",exact=True)).to_be_visible()
        target=sheet.get_by_role("button").filter(has_text=wanted["snapshot"]["titulo"])
        if target.count()==0:
            sheet.get_by_role("button",name=re.compile(r"^Ver mais \d+ sinais$")).click()
        expect(target).to_have_count(1)
        target.click()
    expect(sheet.locator("#brain-detail-title")).to_contain_text("dose ignorada e estoque a revisar")
    section=sheet.get_by_text("Contexto e atualidade da análise",exact=True)
    section.click()
    expect(sheet.get_by_role("list",name="Proveniência da evidência")).to_contain_text("medication-availability")
    (out/"journey-selected.json").write_text(json.dumps({"target":insight,"representative":rep,"journey":journey_key(wanted),"scroll":y},indent=2))
    p.screenshot(path=str(out/"journey-exact-signal.png"),animations="disabled")
    diagnostic(p,"journey-before-context")
    sheet.get_by_role("button",name="Abrir contexto",exact=True).click()
    q.path_is(p,"/saude/medicamentos/detalhes")
    diagnostic(p,"journey-context-receipt")
    assert parse_qs(urlsplit(p.url).query).get("id")==[med["id"]]
    p.get_by_role("button",name="Voltar",exact=True).click()
    q.path_is(p,route)
    expect(p.locator("#brain-detail-title")).to_contain_text(med["nome"],timeout=45000)
    diagnostic(p,"journey-return-before-close")
    p.get_by_role("button",name="Fechar detalhe").click()
    try:
        p.wait_for_function("(y)=>Math.abs(window.scrollY-y)<=30",arg=y,timeout=10000)
    finally:
        diagnostic(p,"journey-return-after-close")
    diagnostic(p,"journey-returned")
    results.append("scrolled central context return preserves position")
    p.goto(q.ORIGIN+"/saude/consultas/detalhes?"+urlencode({"id":qa_consult_id}))
    prep=p.get_by_role("button",name=re.compile("Preparar e acompanhar consulta"))
    expect(prep).to_be_visible(timeout=45000)
    prep.click()
    knowledge=p.get_by_text("Conhecimento documentado para discutir",exact=True)
    expect(knowledge).to_be_visible()
    knowledge.click()
    panel=p.get_by_label("Conhecimento dos medicamentos vinculados")
    expect(panel).to_contain_text("COMPONENTE SINTÉTICO QA")
    expect(panel).to_contain_text(med["nome"])
    expect(panel).not_to_contain_text(q.MEDNAME_B)
    expect(p.get_by_role("region",name="Vault Insight")).to_be_visible(timeout=30000)
    p.screenshot(path=str(out/"consultation-knowledge.png"),animations="disabled")
    results.append("consultation consumer uses same scoped documented attribute and contextual Brain")
    # Keep the original scenario fixture stable; add documentary evidence only for its dedicated case.
    q.TABLES["documents"].extend([doc,doc_other]);q.TABLES.update(supply)
    seed_rows(p,{**supply,"documents":[doc,doc_other]})
    p.goto(q.ORIGIN+"/saude/documentos/detalhes?"+urlencode({"id":doc_id}))
    doc_region=p.get_by_role("region",name="Vault Insight")
    expect(doc_region).to_contain_text("Complete os documentos do processo",timeout=45000)
    expect(p.locator("body")).to_contain_text(doc["title"])
    p.screenshot(path=str(out/"document-context-positive.png"),animations="disabled")
    p.goto(q.ORIGIN+"/saude/documentos/detalhes?"+urlencode({"id":unlinked_id}))
    expect(p.locator("body")).to_contain_text(doc["title"],timeout=45000)
    expect(p.get_by_role("region",name="Vault Insight")).to_have_count(0)
    p.screenshot(path=str(out/"document-context-unlinked.png"),animations="disabled")
    results.append("same-title documents: only the explicitly referenced document receives the supply observation")
    p.goto(q.ORIGIN+"/inteligencia")
    evidence=p.locator("#insight-evidencias > summary")
    expect(evidence).to_be_visible(timeout=45000)
    evidence.click()
    longitudinal=p.get_by_label("Painel longitudinal do VAULT Brain")
    expect(longitudinal).to_be_visible(timeout=45000)
    longitudinal.locator("summary").first.click()
    longitudinal.get_by_role("button",name="Prescrito × Habitual × Registrado").click()
    compare=longitudinal.get_by_role("region",name="Comparação da utilização documentada")
    row=compare.locator("details").filter(has_text=med["nome"])
    expect(row).to_have_count(1)
    row.locator("summary").click()
    expect(row).to_contain_text("Prescrito · cadastro e documento")
    expect(row).to_contain_text("Habitual · janela anterior")
    expect(row).to_contain_text("Nenhuma tomada confirmada; utilização desconhecida")
    expect(row).not_to_contain_text(q.MEDNAME_B)
    longitudinal.get_by_role("button",name="Últimos 30 dias").click()
    expect(longitudinal.get_by_role("button",name="Últimos 30 dias")).to_have_attribute("aria-pressed","true")
    expect(compare).to_contain_text(med["nome"])
    p.screenshot(path=str(out/"longitudinal-comparison.png"),animations="disabled")
    results.append("longitudinal real consumer: independent prescription, habitual and registered axes, period interaction")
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
    # Equivalent shared consumer contract, real browser on each eligible surface.
    completed={**qa_consult,"id":h.uid(9,2),"especialidade":"QA CONSULTA CONCLUÍDA","status":"realizada","data":(datetime.fromisoformat(day)-timedelta(days=2)).date().isoformat(),"proximos_passos":"QA revisar evolução em consulta"}
    q.TABLES["consultas"].append(completed)
    seed_rows(p,{"consultas":[completed]})
    for path,label in [("/","home"),("/hoje","today"),("/saude/careflow","careflow")]:
        p.goto(q.ORIGIN+path)
        if label=="today":
            care=p.locator("#hoje-cuidado")
            expect(care.locator(":scope > summary")).to_be_visible(timeout=45000)
            if care.get_attribute("open") is None: care.locator(":scope > summary").click()
            expect(care).to_have_attribute("open","")
        prompt=p.get_by_role("region",name="Acompanhamento opcional do Brain por consulta")
        expect(prompt).to_be_visible(timeout=45000)
        expect(prompt).to_contain_text("próximos passos")
        prompt.get_by_role("button",name="Por quê?").click()
        expect(prompt).to_contain_text("Não cria pendências")
        href=prompt.get_by_role("link",name="Ver episódio").get_attribute("href")
        assert parse_qs(urlsplit(href).query).get("consulta")==[completed["id"]],repr(href)
        p.screenshot(path=str(out/("consumer-"+label+".png")),animations="disabled")
    results.append("shared episode consumer: Home Today CareFlow positive explicit relation and safe explanation")
    p.goto(q.ORIGIN+"/saude/fenix")
    lens=p.locator("#avatar-evidence-lens-m122")
    expect(lens).to_be_visible(timeout=45000)
    lens.locator("summary").first.click()
    brain=lens.get_by_role("region",name="Brain, evidências declaradas")
    expect(brain).to_be_visible(timeout=45000)
    item=brain.get_by_role("button").first
    expect(item).to_be_visible()
    item.click()
    sheet=p.get_by_role("dialog").filter(has_text="Recibo de evidências")
    expect(sheet).to_be_visible(timeout=30000)
    expect(sheet).not_to_contain_text(q.MEDNAME_B)
    p.screenshot(path=str(out/"consumer-avatar.png"),animations="disabled")
    results.append("Avatar real evidence lens opens scoped observation and receipt")
    p.goto(q.ORIGIN+"/saude/relatorios")
    preview=p.get_by_text(re.compile(r"0 alertas preservados"))
    expect(preview).to_be_visible(timeout=45000)
    p.get_by_role("button",name=re.compile("Factual \\+ Brain")).click()
    expect(p.get_by_text(re.compile(r"[1-9][0-9]* alertas preservados"))).to_be_visible(timeout=45000)
    p.screenshot(path=str(out/"consumer-report-brain.png"),animations="disabled")
    p.get_by_role("button",name=re.compile("^Factual Somente")).click()
    expect(preview).to_be_visible(timeout=30000)
    results.append("report preview: explicit Brain opt-in and opt-out preserve factual boundary")
    # Central intentionally has no BottomNav; move to authenticated More in the same context.
    # The actual person selection below must be a UI interaction, never a fixture overwrite.
    p.goto(q.ORIGIN+"/mais")
    q.path_is(p,"/mais")
    q.wait_nav(p)
    identity=p.locator('[aria-label="Pessoa ativa no Vault"]')
    # The selector trigger is the direct child button, never an option in the open menu.
    trigger=identity.locator("div.relative > button").first
    expect(trigger).to_contain_text(q.NAME_A,timeout=45000)
    duplicate_id=h.uid(8,777)
    before=settings_rows(p)
    assert before and any(row.get("default_person_id")==q.PERSON_A for row in before)
    seed_rows(p,{"settings":[{"id":duplicate_id,"user_id":q.USER,"default_person_id":q.PERSON_A,"created_at":"2000-01-01T00:00:00Z","updated_at":"2000-01-01T00:00:00Z","synced":True}]})
    before=settings_rows(p)
    assert len(before)>=2 and any(row["id"]==duplicate_id for row in before),repr(before)
    trigger.click()
    menu=identity.get_by_text("Pessoas",exact=True)
    expect(menu).to_be_visible(timeout=20000)
    target=identity.get_by_role("button",name=re.compile(re.escape(q.NAME_B)))
    expect(target).to_have_count(1)
    target.click()
    # handleSelect awaits changePerson, which persists settings before closing the menu.
    expect(menu).not_to_be_visible(timeout=30000)
    expect(trigger).to_contain_text(q.NAME_B,timeout=30000)
    expect(trigger).not_to_contain_text(q.NAME_A)
    # Read-only inspection of the real fixture database, never mutate the selected person.
    scope=p.evaluate("""async args=>{if(location.origin!=='http://127.0.0.1:8765')throw Error('fixture origin refused');const db=await new Promise((res,rej)=>{const r=indexedDB.open('vault-db');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});try{const read=s=>new Promise((res,rej)=>{const r=db.transaction(s,'readonly').objectStore(s).getAll();r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});const [settings,persons,meds]=await Promise.all(['settings','persons','medicamentos'].map(read));return {defaults:settings.filter(x=>x.user_id===args.user).map(x=>x.default_person_id),settingsRows:settings.filter(x=>x.user_id===args.user).map(x=>({id:x.id,defaultPersonId:x.default_person_id,updatedAt:x.updated_at,synced:x.synced})),betaPerson:persons.some(x=>x.user_id===args.user&&x.id===args.person),betaMedication:meds.some(x=>x.user_id===args.user&&x.person_id===args.person&&x.id===args.med)};}finally{db.close()}}""",{"user":q.USER,"person":q.PERSON_B,"med":q.MED_B})
    (out/"profile-switch-scope.json").write_text(json.dumps(scope,indent=2))
    p.screenshot(path=str(out/"profile-beta-selected.png"),animations="disabled")
    assert len(scope["settingsRows"])>=2 and all(x==q.PERSON_B for x in scope["defaults"]), "profile switch did not persist the scoped default: "+repr(scope)
    # Controlled unrelated timestamp perturbation on the competing UUID; never changes preference.
    rows=settings_rows(p)
    versions={row.get("default_person_revision") for row in rows}
    assert len(versions)==1 and next(iter(versions)),repr(rows)
    chosen_revision=next(iter(versions))
    competing=next(row for row in rows if row["id"]==duplicate_id)
    assert competing["default_person_id"]==q.PERSON_B
    seed_rows(p,{"settings":[{**competing,"updated_at":"2099-01-01T00:00:00Z"}]})
    late_id=h.uid(8,778)
    seed_rows(p,{"settings":[{"id":late_id,"user_id":q.USER,"default_person_id":q.PERSON_A,"created_at":"2000-01-01T00:00:00Z","updated_at":"2099-12-01T00:00:00Z","synced":True}]})
    (out/"concurrent-settings-proof.json").write_text(json.dumps({"before":[{"id":row["id"],"default":row.get("default_person_id")} for row in before],"after":[{"id":row["id"],"default":row.get("default_person_id"),"updated_at":row.get("updated_at"),"revision":row.get("default_person_revision")} for row in settings_rows(p)]},indent=2))
    # Wait for actual PATCH confirmation on shared loopback server, never force remote identity.
    deadline=time.monotonic()+30
    while time.monotonic()<deadline:
        with q.LOCK: remote=next((row for row in q.TABLES["settings"] if row["user_id"]==q.USER),{})
        if remote.get("default_person_id")==q.PERSON_B and remote.get("default_person_revision")==chosen_revision:break
        p.wait_for_timeout(250)
    else: raise AssertionError("explicit preference never reached shared synthetic server: "+repr(remote))
    (out/"remote-preference-confirmed.json").write_text(json.dumps({"id":remote["id"],"default_person_id":remote["default_person_id"],"revision":remote["default_person_revision"]},indent=2))
    # R15 exposed a naturally occurring duplicate local/remote settings row.
    # Do not delete or overwrite the competing fixture: the product must
    # resolve the durable preference itself after a completely new page load.
    # The original positive Beta and negative Alfa DOM assertions remain.
    assert scope["betaPerson"] and scope["betaMedication"], "beta fixture missing from actual IndexedDB: "+repr(scope)
    p.goto(q.ORIGIN+"/saude/medicamentos")
    expect(p.get_by_role("button",name=re.compile("Abrir (?:Gaveta 360|Gaveta de medicamentos) de "+re.escape(q.MEDNAME_B)))).to_be_visible(timeout=45000)
    expect(p.locator("body")).not_to_contain_text(med["nome"])
    p.goto(q.ORIGIN+route+"?"+urlencode({"insight":insight}))
    expect(p.get_by_role("textbox",name="Pesquisar na Central de Inteligência")).to_be_visible(timeout=45000)
    expect(p.locator("#brain-detail-title")).to_have_count(0)
    expect(p.locator("body")).not_to_contain_text(med["nome"])
    p.screenshot(path=str(out/"same-session-profile-b.png"),animations="disabled")
    p.reload()
    expect(p.get_by_role("textbox",name="Pesquisar na Central de Inteligência")).to_be_visible(timeout=45000)
    expect(p.locator("#brain-detail-title")).to_have_count(0)
    p.goto(q.ORIGIN+"/saude/medicamentos")
    expect(p.get_by_role("button",name=re.compile("Abrir (?:Gaveta 360|Gaveta de medicamentos) de "+re.escape(q.MEDNAME_B)))).to_be_visible(timeout=45000)
    expect(p.locator("body")).not_to_contain_text(med["nome"])
    results.append("same authenticated browser session: real profile switch A to B and stale deep link refused")
    results.append("explicit competing settings UUIDs preserved; unrelated timestamp cannot undo real UI selection")
    assert any(row["id"]==late_id for row in settings_rows(p))
    p.goto(q.ORIGIN+"/saude/careflow")
    expect(p.get_by_role("heading",name="Acompanhamento clínico")).to_be_visible(timeout=45000)
    expect(p.get_by_role("region",name="Acompanhamento opcional do Brain por consulta")).to_have_count(0)
    results.append("foreign person cannot receive the shared consultation episode prompt")
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        ctx=q.new_context(browser,390);p=ctx.new_page();p.emulate_media(reduced_motion="reduce")
        try:
            run(p)
            ctx.close()
            # Separate authenticated context for the other synthetic person.
            ctx=q.new_context(browser,390);p=ctx.new_page()
            # Independent browser with a pre-existing Beta default in the
            # synthetic remote fixture. No post-login override of identity.
            assert any(row.get("default_person_id")==q.PERSON_B and row.get("default_person_revision") for row in q.TABLES["settings"]),"second device must use actual synced preference"
            q.login(p,profile=q.NAME_B)
            p.goto(q.ORIGIN+"/saude/medicamentos")
            expect(p.get_by_role("button",name=re.compile("Abrir (?:Gaveta 360|Gaveta de medicamentos) de "+re.escape(q.MEDNAME_B)))).to_be_visible(timeout=45000)
            expect(p.locator("body")).not_to_contain_text(med["nome"])
            p.goto(q.ORIGIN+route+"?"+urlencode({"insight":insight}))
            expect(p.get_by_role("textbox",name="Pesquisar na Central de Inteligência")).to_be_visible(timeout=45000)
            expect(p.get_by_role("heading",name="Alertas e evidências")).to_be_visible()
            expect(p.locator("#brain-detail-title")).to_have_count(0)
            expect(p.locator("body")).not_to_contain_text(med["nome"])
            results.append("person B rejects person A insight in independent browser using persisted remote preference")
            p.goto(q.ORIGIN+"/mais");q.wait_nav(p)
            identity=p.locator('[aria-label="Pessoa ativa no Vault"]');trigger=identity.locator("div.relative > button").first
            expect(trigger).to_contain_text(q.NAME_B,timeout=45000)
            with q.LOCK: previous=next(row["default_person_revision"] for row in q.TABLES["settings"] if row["user_id"]==q.USER)
            trigger.click();identity.get_by_role("button",name=re.compile(re.escape(q.NAME_A))).click()
            expect(trigger).to_contain_text(q.NAME_A,timeout=30000)
            deadline=time.monotonic()+40
            while time.monotonic()<deadline:
                with q.LOCK: remote=next(row for row in q.TABLES["settings"] if row["user_id"]==q.USER)
                if remote.get("default_person_id")==q.PERSON_A and remote.get("default_person_revision","")>previous:break
                p.wait_for_timeout(250)
            else: raise AssertionError("second device did not transmit later selection")
            (out/"second-device-preference.json").write_text(json.dumps({"previous":previous,"new":remote["default_person_revision"],"default":remote["default_person_id"]},indent=2))
            ctx.close()
            ctx=q.new_context(browser,390);p=ctx.new_page();q.login(p,profile=q.NAME_A)
            p.goto(q.ORIGIN+"/saude/medicamentos")
            expect(p.get_by_role("button",name=re.compile("Abrir (?:Gaveta 360|Gaveta de medicamentos) de "+re.escape(q.MEDNAME_A)))).to_be_visible(timeout=45000)
            expect(p.locator("body")).not_to_contain_text(q.MEDNAME_B)
            results.append("later choice from independent device persisted and third session reads it")
            # Actual offline UI decision plus a terminal obsolete-client V4 queue
            # fixture. Neither the new client's ledger nor the queue ACK is seeded.
            p.goto(q.ORIGIN+route+"?"+urlencode({"insight":insight}))
            detail=p.get_by_role("dialog").filter(has=p.locator("#brain-detail-title"))
            expect(detail).to_be_visible(timeout=45000)
            expect(detail.get_by_role("button",name="Útil",exact=True)).to_be_visible()
            with q.LOCK:
                remote_before=json.loads(json.dumps(next(row for row in q.TABLES["settings"] if row["user_id"]==q.USER)))
            assert any(a.get("insight_id")==insight for a in remote_before.get("brain_v5_alert_ledger",[]))
            sid=remote_before["id"]
            endpoint=q.ORIGIN+"/rest/v1/settings?"+urlencode({"id":"eq."+sid,"user_id":"eq."+q.USER})
            def patch_remote(payload):
                req=urllib.request.Request(endpoint,data=json.dumps(payload).encode(),method="PATCH",headers={"Content-Type":"application/json","Prefer":"return=representation"})
                try:
                    with urllib.request.urlopen(req,timeout=10) as response:return response.status,json.load(response)
                except urllib.error.HTTPError as exc:return exc.code,json.loads(exc.read())
            ctx.set_offline(True)
            try:
                detail.get_by_role("button",name="Útil",exact=True).click()
                queue_read="""async user=>{const db=await new Promise((res,rej)=>{const r=indexedDB.open('vault-db');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});try{return await new Promise((res,rej)=>{const r=db.transaction('syncQueue','readonly').objectStore('syncQueue').getAll();r.onsuccess=()=>res(r.result.filter(x=>x.table==='settings'&&x.payload.user_id===user));r.onerror=()=>rej(r.error)})}finally{db.close()}}"""
                deadline=time.monotonic()+15
                while time.monotonic()<deadline:
                    pending=p.evaluate(queue_read,q.USER)
                    if any(any(a.get("insight_id")==insight and a.get("feedback")=="useful" for a in row["payload"].get("brain_v5_alert_ledger",[])) for row in pending):break
                    p.wait_for_timeout(250)
                else:raise AssertionError("offline UI intent not durably queued")
                status,_=patch_remote({"brain_v5_alert_ledger":[]})
                assert status==409,"legacy snapshot accepted by loopback guard"
                status,_=patch_remote({"updated_at":remote_before["updated_at"]})
                assert status==409,"omitted V4 legacy request received false ACK"
                with q.LOCK:
                    remote_now=json.loads(json.dumps(next(row for row in q.TABLES["settings"] if row["user_id"]==q.USER)))
                source=next(a for a in remote_now["brain_v5_alert_ledger"] if a.get("insight_id")==insight)
                concurrent={**source,"key":q.PERSON_B+":qa-concurrent","person_id":q.PERSON_B,"insight_id":"qa-concurrent-remote","state":"resolved"}
                status,_=patch_remote({"brain_v5_alert_ledger":remote_now["brain_v5_alert_ledger"]+[concurrent],"settings_ledger_cas":remote_now["updated_at"]})
                assert status==200,"concurrent device fixture rejected"
                alias=h.uid(8,901)
                qid=h.uid(8,902)
                reviewed=datetime.now(timezone.utc).isoformat().replace("+00:00","Z")
                decision={"person_id":q.PERSON_B,"entity_type":"medicamento","entity_id":q.MED_B,"issue_key":"qa-obsolete-v4","detected_value":"QA","suggested_value":"QA revisão","decision":"dismissed","reviewed_at":reviewed}
                seed_rows(p,{"syncQueue":[{"id":qid,"chave":"settings:"+alias,"table":"settings","operation":"update","payload":{"id":alias,"user_id":q.USER,"updated_at":reviewed,"health_intelligence_decisions":[decision]},"created_at":reviewed,"updated_at":reviewed,"retry_count":5,"failed":True,"error":"Settings sync error: VAULT_SETTINGS_LEDGER_GUARD: obsolete writer; ledger not acknowledged","next_retry_at":None}]})
                (out/"offline-settings-pending.json").write_text(json.dumps({"offline_ui":pending,"legacy_v4_queue_id":qid,"old_writer_status":409,"concurrent_key":concurrent["key"]},indent=2))
            finally:ctx.set_offline(False)
            deadline=time.monotonic()+90
            while time.monotonic()<deadline:
                with q.LOCK:remote_final=json.loads(json.dumps(next(row for row in q.TABLES["settings"] if row["user_id"]==q.USER)))
                pending_after=p.evaluate(queue_read,q.USER)
                if (any(a.get("insight_id")==insight and a.get("feedback")=="useful" for a in remote_final.get("brain_v5_alert_ledger",[]))
                    and any(a.get("key")==concurrent["key"] for a in remote_final.get("brain_v5_alert_ledger",[]))
                    and any(a.get("issue_key")==decision["issue_key"] for a in remote_final.get("health_intelligence_decisions",[]))
                    and not any(row["id"]==qid for row in pending_after)):break
                p.evaluate("window.dispatchEvent(new Event('sync:process'))")
                p.wait_for_timeout(1000)
            else:raise AssertionError("offline/obsolete writer replay did not preserve both ledgers and concurrent device intent: "+repr(pending_after)[:4000])
            assert remote_final["default_person_id"]==q.PERSON_A
            (out/"offline-settings-replayed.json").write_text(json.dumps({"v5_feedback":"useful","v4_decision":decision["issue_key"],"concurrent_key":concurrent["key"],"legacy_queue_acknowledged":True,"preference":remote_final["default_person_id"]},indent=2))
            results.append("actual offline Brain feedback and obsolete V4 outbox replay preserve independent device intent")
            ctx.close()
            # Different synthetic account; no production RLS claim.
            q.USER="10000000-0000-4000-8000-000000000099"
            q.EMAIL="qa-other-account@example.invalid"
            q.PASSWORD="QA-SYNTHETIC-OTHER-0002"
            q.PERSON_A="20000000-0000-4000-8000-000000000099"
            q.NAME_A="QA Conta Distinta"
            q.MED_A="30000000-0000-4000-8000-000000000099"
            q.MEDNAME_A="QA MEDICAMENTO CONTA DISTINTA"
            q.TABLES={"persons":[q.person(q.PERSON_A,q.NAME_A,"#38BDF8",True)],"medicamentos":[q.med(q.MED_A,q.PERSON_A,q.MEDNAME_A)],"settings":[{"id":q.USER,"user_id":q.USER,"default_person_id":q.PERSON_A,"created_at":q.NOW,"updated_at":q.NOW,"synced":True}]}
            g.AUTH_MODE="legacy"
            ctx=q.new_context(browser,390);p=ctx.new_page()
            q.login(p,profile=q.NAME_A)
            p.goto(q.ORIGIN+"/saude/medicamentos")
            expect(p.get_by_role("button",name=re.compile("Abrir (?:Gaveta 360|Gaveta de medicamentos) de "+re.escape(q.MEDNAME_A)))).to_be_visible(timeout=45000)
            expect(p.locator("body")).not_to_contain_text(med["nome"])
            p.goto(q.ORIGIN+route+"?"+urlencode({"insight":insight}))
            expect(p.get_by_role("textbox",name="Pesquisar na Central de Inteligência")).to_be_visible(timeout=45000)
            expect(p.locator("#brain-detail-title")).to_have_count(0)
            expect(p.locator("body")).not_to_contain_text(med["nome"])
            p.screenshot(path=str(out/"different-account.png"),animations="disabled")
            results.append("different synthetic authenticated account refuses foreign insight")
        except Exception:
            try: diagnostic(p,"failure-diagnostic")
            except Exception as error: (out/"diagnostic-error.txt").write_text(str(error))
            p.screenshot(path=str(out/"failure.png"),animations="disabled",timeout=5000)
            raise
        finally:
            ctx.close();browser.close()
finally:
    server.shutdown()
    (out/"results.json").write_text(json.dumps({"passed":results,"scope":"synthetic loopback; no physical Android"},indent=2))
assert len(results)==17
