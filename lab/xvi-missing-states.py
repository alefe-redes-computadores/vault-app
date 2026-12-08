#!/usr/bin/env python3
"""Supplemental missing-state captures from the exact exported app, synthetic only.
A delayed or rejected real loopback request is not an invented UI state.
No clinical writes; native tactile feedback remains outside this browser proof."""
import argparse,base64,json,threading,time,traceback
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright,expect
import qa_browser as q
import qa_h01_h04 as h

class Server(q.Server):
    persons_mode="normal"
    storage_attempts=0
    def do_GET(self):
        if self.path.split("?")[0]=="/rest/v1/persons":
            mode=type(self).persons_mode
            if mode=="slow":
                time.sleep(5)
            elif mode=="reject":
                return self.js(503,{"message":"QA synthetic profile read unavailable"})
        return super().do_GET()
    def do_POST(self):
        if self.path.startswith("/storage/v1/object/vault-attachments/"):
            n=int(self.headers.get("Content-Length","0"))
            if n>100000:
                return self.js(413,{"message":"QA synthetic upload too large"})
            self.rfile.read(n)
            type(self).storage_attempts+=1
            time.sleep(5)
            return self.js(503,{"message":"QA synthetic storage rejected"})
        return super().do_POST()

def capture(p,d,name):
    assert p.url.startswith(q.ORIGIN+"/"),"nonlab"
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+2"),name+" overflow"
    p.screenshot(path=str(d/(name+".png")),animations="disabled")

def begin_login(p):
    p.goto(q.ORIGIN+"/login")
    expect(p.get_by_role("button",name="Entrar",exact=True)).to_be_visible(timeout=30000)
    p.locator("input[type=email]").fill(q.EMAIL)
    p.locator("input[type=password]").fill(q.PASSWORD)
    start=len(q.AUTH_EVENTS)
    p.get_by_role("button",name="Entrar",exact=True).click()
    p.wait_for_function("location.pathname !== '/login'",timeout=30000)
    assert "PASSWORD" in q.AUTH_EVENTS[start:],"login not observed"

def startup(browser,width,scale,d):
    ctx=q.new_context(browser,width)
    ctx.add_init_script("document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.fontSize='"+str(scale)+"%')")
    p=ctx.new_page()
    try:
        Server.persons_mode="slow"
        begin_login(p)
        startup=p.locator("main.vault-auth-surface")
        expect(startup.get_by_text("Preparando seu espaço",exact=True)).to_be_visible(timeout=10000)
        capture(p,d,"UX08-real-initial-read")
        expect(p.get_by_role("navigation",name="Navegação principal")).not_to_be_visible()
        Server.persons_mode="normal"
        q.select_profile(p)
        capture(p,d,"UX08-ready-no-success-interstitial")
    finally:
        Server.persons_mode="normal"
        ctx.close()
    ctx=q.new_context(browser,width)
    ctx.add_init_script("document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.fontSize='"+str(scale)+"%')")
    p=ctx.new_page()
    try:
        Server.persons_mode="reject"
        begin_login(p)
        expect(p.get_by_text("Não foi possível abrir seu espaço",exact=True)).to_be_visible(timeout=90000)
        expect(p.get_by_role("button",name="Tentar novamente",exact=True)).to_be_enabled()
        expect(p.get_by_role("navigation",name="Navegação principal")).not_to_be_visible()
        assert "/onboarding" not in p.url,"premature onboarding"
        capture(p,d,"UX08-blocking-failure")
        Server.persons_mode="normal"
        p.get_by_role("button",name="Tentar novamente",exact=True).click()
        q.select_profile(p)
        capture(p,d,"UX08-recovered")
        p.goto(q.ORIGIN+"/")
        q.wait_nav(p)
        p.wait_for_function("!!navigator.serviceWorker.controller",timeout=30000)
        # Confirm the real app shell has been visited and its worker controls this client.
        p.reload()
        q.wait_nav(p)
        q.OUTAGE=True
        ctx.set_offline(True)
        try:
            p.reload(wait_until="domcontentloaded")
            q.wait_nav(p)
            capture(p,d,"UX08-offline-authorized")
        finally:
            ctx.set_offline(False)
            q.OUTAGE=False
        return {"status":"PASS","states":"initial read, actual rejected profile read, retry, authorized cached startup"}
    finally:
        Server.persons_mode="normal"
        q.OUTAGE=False
        ctx.close()

def loading_and_feedback(browser,width,scale,d):
    ctx=q.new_context(browser,width)
    ctx.add_init_script("document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.fontSize='"+str(scale)+"%')")
    p=ctx.new_page()
    lock=None
    try:
        p.emulate_media(reduced_motion="reduce")
        q.login(p);h.seed_fixture(p)
        # Keep a real readwrite transaction alive, without modifying any row,
        # so the normal documents live-query visibly waits for IndexedDB.
        lock=ctx.new_page()
        lock.goto(q.ORIGIN+"/__qa__/blank")
        lock.evaluate("""async()=>{if(location.origin!=='http://127.0.0.1:8765')throw Error('nonlab');const db=await new Promise((res,rej)=>{const r=indexedDB.open('vault-db');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});window.__qaRelease=false;await new Promise((res,rej)=>{const tx=db.transaction('documents','readwrite');const store=tx.objectStore('documents');const limit=performance.now()+12000;let first=true;const pump=()=>{const r=store.get('__qa_nonexistent__');r.onerror=rej;r.onsuccess=()=>{if(first){first=false;res()}if(!window.__qaRelease&&performance.now()<limit)pump()}};tx.oncomplete=()=>db.close();tx.onabort=()=>db.close();pump()})}""")
        try:
            p.goto(q.ORIGIN+"/documentos",wait_until="domcontentloaded")
            skeleton=p.get_by_role("status",name="Carregando registros",exact=True)
            expect(skeleton.first).to_be_visible(timeout=10000)
            capture(p,d,"UX10-real-indexeddb-loading")
            assert skeleton.first.locator(".motion-safe\\:animate-pulse").first.evaluate("(e)=>getComputedStyle(e).animationName")== "none","reduced motion ignored"
        finally:
            lock.evaluate("window.__qaRelease=true")
        expect(p.get_by_text("QA Documento feedback estados",exact=True)).to_be_visible(timeout=60000)
        capture(p,d,"UX10-loaded-after-read")
        p.goto(q.ORIGIN+"/documentos/editar?id="+h.uid(6,95))
        title=p.get_by_role("textbox",name="Título *",exact=True)
        expect(title).to_have_value("QA Documento feedback estados",timeout=60000)
        png=base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aLZsAAAAASUVORK5CYII=")
        p.locator('input[type=file][multiple]').set_input_files([{"name":"qa.png","mimeType":"image/png","buffer":png},{"name":"qa.txt","mimeType":"text/plain","buffer":b"synthetic"}])
        info=p.get_by_role("status").filter(has_text="Alguns arquivos foram ignorados")
        expect(info).to_be_visible(timeout=10000)
        capture(p,d,"TO01-info")
        title.fill("QA Documento feedback estados revisado")
        save=p.get_by_role("button",name="Salvar alterações",exact=True)
        expect(save).to_be_enabled()
        start=Server.storage_attempts
        save.click()
        loading=p.get_by_role("button",name="Salvando…",exact=True)
        expect(loading).to_be_visible(timeout=10000)
        expect(loading).to_be_disabled()
        expect(loading).to_have_attribute("aria-busy","true")
        capture(p,d,"CT01-FM01-actual-loading")
        expect(p.get_by_role("alert").filter(has_text="Falha na operação")).to_be_visible(timeout=30000)
        assert Server.storage_attempts>start,"upload failure not exercised"
        expect(title).to_have_value("QA Documento feedback estados revisado")
        expect(save).to_be_enabled()
        capture(p,d,"FM01-recoverable-upload-failure")
        return {"status":"PASS","states":"real local read loading, reduced motion, info toast, disabled actual upload button, retained draft after failure"}
    finally:
        if lock:lock.close()
        ctx.close()

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--out",type=Path,required=True)
    ap.add_argument("--evidence",type=Path,required=True)
    ap.add_argument("--sha",required=True)
    a=ap.parse_args();a.evidence.mkdir(parents=True,exist_ok=True);q.ROOT=a.out.resolve()
    h.fixtures(datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat())
    q.TABLES["documents"].append({"id":h.uid(6,95),"user_id":q.USER,"person_id":q.PERSON_A,"category_id":"pessoal","type":"outro","title":"QA Documento feedback estados","metadata":{},"attachments":[],"is_favorite":False,"created_at":q.NOW,"updated_at":q.NOW,"synced":True})
    server=q.ThreadingHTTPServer(("127.0.0.1",8765),Server)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    report={"sha":a.sha,"synthetic":True,"cases":{},"limitations":["Browser only, real synthetic transport and IndexedDB contention, not hosted ACK or native haptics.","Loading CTA is actual operation, not a fabricated toast. Unobserved toast variants are not certified."]}
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(headless=True)
            for width,scale in ((320,125),(390,100),(430,125)):
                key=f"{width}-{scale}";d=a.evidence/key;d.mkdir(exist_ok=True)
                result={};report["cases"][key]=result
                for name,action in (("UX08",startup),("UX10_CT01_FM01_TO01_UX11",loading_and_feedback)):
                    try:result[name]=action(browser,width,scale,d)
                    except Exception as e:
                        traceback.print_exc();result[name]={"status":"FAIL","error":str(e)}
                    (a.evidence/"missing-states.json").write_text(json.dumps(report,indent=2,ensure_ascii=False))
            browser.close()
    finally:
        server.shutdown()
    assert len(report["cases"])==3 and all(all(v.get("status")=="PASS" for v in cell.values()) for cell in report["cases"].values()),"Supplemental missing states incomplete; inspect actual evidence"
    print("XVI_MISSING_STATES_PASS")
if __name__=="__main__":main()
