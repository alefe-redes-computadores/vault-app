#!/usr/bin/env python3
"""Exact-tree paint/interaction proof; synthetic loopback only.
Real clock is mandatory; optional fixed-Date capture control is diagnostic only."""
import argparse,json,threading,time,traceback
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright,expect
import qa_experience_visual_terminal as t
q=t.q; h=t.h; x=t.x
a=argparse.ArgumentParser();a.add_argument("--out",type=Path,required=True);a.add_argument("--evidence",type=Path,required=True);a.add_argument("--sha",required=True);a.add_argument("--clock-control",action="store_true");args=a.parse_args()
args.evidence.mkdir(parents=True,exist_ok=True);q.ROOT=args.out.resolve()
assert (q.ROOT/"index.html").is_file()
today=datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat()
x.fixtures(today);x.AUTH_MODE="premium";doc=h.uid(6,991)
q.TABLES["documents"].append({"id":doc,"user_id":q.USER,"person_id":q.PERSON_A,"category_id":"pessoal","type":"outro","title":"QA Documento pessoal A","metadata":{},"attachments":[],"is_favorite":False,"created_at":q.NOW,"updated_at":q.NOW,"synced":True})
server=q.ThreadingHTTPServer(("127.0.0.1",8765),x.Server);threading.Thread(target=server.serve_forever,daemon=True).start()
report={"sha":args.sha,"synthetic":True,"cases":{}}
PAINT="""el=>{const r=el.getBoundingClientRect(),anc=[];let opacity=1,hidden=false;for(let n=el;n;n=n.parentElement){const s=getComputedStyle(n);opacity*=Number(s.opacity);hidden ||= s.visibility==='hidden'||s.display==='none';anc.push({tag:n.tagName,opacity:s.opacity,visibility:s.visibility,display:s.display});}const cx=r.x+r.width/2,cy=r.y+r.height/2;const hit=document.elementFromPoint(cx,cy);return {opacity,hidden,x:r.x,y:r.y,width:r.width,height:r.height,vw:innerWidth,vh:innerHeight,hit:!!hit&&(el===hit||el.contains(hit)),anc};}"""
def proof(loc,record,label,scroll=False):
    expect(loc).to_be_visible(timeout=15000)
    if scroll:loc.scroll_into_view_if_needed()
    end=time.monotonic()+4
    while True:
        p=loc.evaluate(PAINT);record[label]=p
        if p["opacity"]>=0.95 and not p["hidden"] and p["width"]>0 and p["height"]>0 and p["hit"]:return
        if time.monotonic()>=end:raise AssertionError("not painted/hit-testable: "+label+" "+json.dumps(p))
        loc.page.wait_for_timeout(50)
def capture_for(record):
    def capture(p,d,name,full=False):
        if name not in ("SR01-empty","SR01-UX10-local-empty","TO01-FM01-error","TO01-success","TO02-error-details"):return name+".png"
        assert p.url.startswith(q.ORIGIN+"/")
        if name=="SR01-empty":
            title=p.get_by_role("heading",name="Nenhum resultado",exact=True)
            proof(title,record,name+"-heading")
            action=p.get_by_role("button",name="Limpar busca e filtros",exact=True)
            proof(action,record,name+"-action",scroll=True)
        elif name=="SR01-UX10-local-empty":
            expect(p.get_by_text("Procurando documentos de saúde?",exact=True)).to_have_count(0)
            action=p.get_by_role("button",name="Limpar busca e filtros",exact=True)
            proof(action,record,name+"-action",scroll=True)
        elif name=="TO01-FM01-error":
            alert=p.get_by_role("alert").filter(has_text="Falha na operação")
            proof(alert,record,name+"-alert")
            proof(alert.locator("..").get_by_role("button",name="Detalhes",exact=True),record,name+"-details")
        elif name=="TO01-success":
            proof(p.get_by_role("status").filter(has_text="Documento atualizado"),record,name+"-status")
        else:
            proof(p.get_by_role("heading",name="O que aconteceu?",exact=True),record,name+"-details",scroll=True)
        p.screenshot(path=str(d/(name+".png")),animations="allow")
        if name in ("SR01-empty","SR01-UX10-local-empty"):
            action.click()
            if name=="SR01-empty":
                expect(p.get_by_role("searchbox",name="Pesquisar ou escrever um comando",exact=True)).to_have_value("")
                expect(p.get_by_text("Comandos",exact=True)).to_be_visible()
            else:
                expect(p.get_by_role("searchbox",name="Buscar em Documentos",exact=True)).to_have_value("")
                expect(p.get_by_text("QA Documento pessoal A",exact=True)).to_be_visible()
                expect(p.get_by_text("Procurando documentos de saúde?",exact=True)).to_be_visible()
        return name+".png"
    return capture
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        cases=[("real",w,s) for w in (320,360,390,430) for s in (100,125)]
        if args.clock_control:cases += [("fixed",390,100),("fixed",320,125)]
        for mode,w,s in cases:
            key=f"{mode}-{w}-{s}";d=args.evidence/key;d.mkdir(exist_ok=True);row={"paint":{}};report["cases"][key]=row
            c=q.new_context(browser,w)
            c.add_init_script("(()=>{const apply=()=>{if(document.documentElement)document.documentElement.style.fontSize='"+str(s)+"%'};apply();new MutationObserver(apply).observe(document,{childList:true});document.addEventListener('DOMContentLoaded',apply)})()")
            p=c.new_page()
            try:
                if mode=="fixed":p.clock.set_fixed_time(datetime.fromisoformat(today+"T12:00:00").replace(tzinfo=ZoneInfo("America/Sao_Paulo")))
                q.login(p);h.seed_fixture(p);x.seed_device(p);t.capture=capture_for(row["paint"])
                for k,fn in (("search",lambda:t.search(p,d)),("form",lambda:t.form(p,d,doc))):
                    try:row[k]=fn()
                    except Exception as e:
                        row[k]={"status":"FAIL","error":str(e)};traceback.print_exc();p.screenshot(path=str(d/(k+"-failure.png")),animations="allow")
            except Exception as e:
                row["setup"]={"status":"FAIL","error":str(e)};traceback.print_exc()
            finally:
                c.close();(args.evidence/"paint.json").write_text(json.dumps(report,ensure_ascii=False,indent=2))
            print("PAINT",key,{k:v.get("status") for k,v in row.items() if k!="paint"},flush=True)
        browser.close()
finally:server.shutdown()
assert len(report["cases"])==(10 if args.clock_control else 8)
assert all(all(row.get(k,{}).get("status")=="PASS" for k in ("search","form")) for name,row in report["cases"].items() if name.startswith("real-")),"real-time visual proof failed"
print("XVI_REAL_CLOCK_PAINT_PASS; no synthetic clock used for mandatory cases")
