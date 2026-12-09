#!/usr/bin/env python3
"""Paired real static-Web performance evidence, not hosted or native certification."""
import argparse, copy, json, math, statistics, threading, time
from collections import Counter
from urllib.parse import urlsplit
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright, expect
import qa_browser as q
import qa_h01_h04 as h

def duration(action):
    start=time.perf_counter_ns()
    action()
    return (time.perf_counter_ns()-start)/1e6

def summary(values):
    ordered=sorted(values)
    return {"n":len(values),"p50_ms":round(statistics.median(values),2),
            "p95_ms":round(ordered[math.ceil(len(ordered)*.95)-1],2),
            "samples_ms":[round(v,2) for v in values]}

def run(browser,root,rounds):
    q.ROOT=root.resolve()
    ctx=q.new_context(browser,390)
    p=ctx.new_page()
    results={k:[] for k in ("authenticated_reload","document_navigation","document_search","document_clear","offline_search")}
    resources=[]
    network=[]
    reload_navigation=[]
    stage_requests=Counter()
    def record_request(request):
        path=urlsplit(request.url).path
        if path.startswith('/auth/v1/'):
            stage_requests['auth:'+path.rsplit('/',1)[-1]]+=1
        elif path.startswith('/rest/v1/'):
            stage_requests['rest']+=1
        elif request.resource_type in ('document','script','stylesheet','font'):
            stage_requests[request.resource_type]+=1
    p.on('request',record_request)
    try:
        login_ms=duration(lambda:q.login(p))
        h.seed_fixture(p)
        nav=p.get_by_role("navigation",name="Navegação principal")
        heading=p.get_by_role("heading",name="Cofre Pessoal",exact=True)
        search=p.locator('input[type=search]:visible').first
        target=p.get_by_text("QA PERF Documento alvo",exact=True).first
        empty=p.get_by_text("Nenhum documento encontrado",exact=True)
        for i in range(rounds+3):
            p.goto(q.ORIGIN+"/")
            q.wait_nav(p)
            stage_requests.clear()
            cold=duration(lambda:(p.reload(),q.wait_nav(p)))
            reload_counts=dict(stage_requests)
            nav_timing=p.evaluate("""()=>{const n=performance.getEntriesByType('navigation')[0];return n?{response_start:n.responseStart,dom_interactive:n.domInteractive,dom_content_loaded:n.domContentLoadedEventEnd,load_end:n.loadEventEnd}:null}""")
            stage_requests.clear()
            def navigate():
                nav.get_by_role("button",name="Documentos",exact=True).click()
                q.path_is(p,"/documentos")
                expect(heading).to_be_visible(timeout=60000)
                expect(target).to_be_visible(timeout=60000)
                expect(search).to_be_visible()
            nav_ms=duration(navigate)
            navigation_counts=dict(stage_requests)
            find_ms=duration(lambda:(search.fill("QA PERF sem correspondência"),expect(empty).to_be_visible(timeout=30000)))
            clear_ms=duration(lambda:(search.fill(""),expect(target).to_be_visible(timeout=30000)))
            # The local search must remain usable with the fixture transport unavailable.
            q.OUTAGE=True
            try:
                offline_ms=duration(lambda:(search.fill("QA PERF sem correspondência"),expect(empty).to_be_visible(timeout=30000)))
                search.fill("")
                expect(target).to_be_visible(timeout=30000)
            finally:q.OUTAGE=False
            if i>=3:
                for key,value in zip(results,(cold,nav_ms,find_ms,clear_ms,offline_ms)):
                    results[key].append(value)
                network.append({'reload':reload_counts,'document_navigation':navigation_counts})
                reload_navigation.append(nav_timing)
                resources.append(p.evaluate("""()=>{const r=performance.getEntriesByType('resource');return {resource_entries:r.length,script_entries:r.filter(e=>e.initiatorType==='script').length,transfer_bytes:r.reduce((a,e)=>a+(e.transferSize||0),0)}}"""))
        return {"first_synthetic_login_ms":round(login_ms,2),"measurements":{k:summary(v) for k,v in results.items()},"resource_samples":resources,"network_samples":network,"reload_navigation":reload_navigation}
    finally:
        q.OUTAGE=False
        ctx.close()

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--baseline",type=Path,required=True)
    ap.add_argument("--candidate",type=Path,required=True)
    ap.add_argument("--baseline-sha",required=True)
    ap.add_argument("--sha",required=True)
    ap.add_argument("--evidence",type=Path,required=True)
    args=ap.parse_args()
    h.fixtures(datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat())
    for n in range(1,121):
        q.TABLES["documents"].append({"id":h.uid(8,n),"user_id":q.USER,"person_id":q.PERSON_A,"category_id":"pessoal","type":"rg","title":"QA PERF Documento "+("alvo" if n==120 else str(n)),"metadata":{},"attachments":[],"is_favorite":False,"created_at":f"2026-11-27T12:{n//60:02d}:{n%60:02d}.000Z","updated_at":q.NOW,"synced":True})
    fixture=copy.deepcopy(q.TABLES)
    args.evidence.parent.mkdir(parents=True,exist_ok=True)
    server=q.ThreadingHTTPServer(("127.0.0.1",8765),q.Server)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    result={"baseline_sha":args.baseline_sha,"candidate_sha":args.sha,"synthetic":True,"width":390,"warmups_per_context":3,"rounds_per_context":6,"blocks_per_side":4,"execution_order":[],"blocks":{"baseline":[],"candidate":[]},"limitations":["Same CI runner and browser, order counterbalanced over fresh contexts; authenticated reload is not cold Android startup.","Browser-observed requests may not include service-worker-initiated requests; counts are not SDK call counts or React renders.","Navigation timings can be incomplete at the readiness marker; zero load_end is not zero latency.","Offline fixture transport, not physical device or hosted ACK. No clinical production writes."]}
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(headless=True)
            paths={"baseline":args.baseline,"candidate":args.candidate}
            for block in range(4):
                order=("baseline","candidate") if block%2==0 else ("candidate","baseline")
                for label in order:
                    q.TABLES.clear()
                    q.TABLES.update(copy.deepcopy(fixture))
                    q.AUTH_EVENTS.clear()
                    q.NETWORK_EVENTS.clear()
                    result["execution_order"].append({"block":block,"side":label})
                    observed=run(browser,paths[label],6)
                    result["blocks"][label].append(observed)
                    print("XVIII_WEB_PERF_BLOCK",label,block,json.dumps({k:{"p50_ms":v["p50_ms"],"p95_ms":v["p95_ms"]} for k,v in observed["measurements"].items()}),flush=True)
            browser.close()
        for label,blocks in result["blocks"].items():
            keys=blocks[0]["measurements"].keys()
            result[label]={"measurements":{k:summary([value for block in blocks for value in block["measurements"][k]["samples_ms"]]) for k in keys},"first_login_samples_ms":[block["first_synthetic_login_ms"] for block in blocks],"network_samples":[row for block in blocks for row in block["network_samples"]]}
            assert all(v["n"]==24 for v in result[label]["measurements"].values())
            for stage in ("reload","document_navigation"):
                counts=Counter()
                for sample in result[label]["network_samples"]:counts.update(sample[stage])
                print("XVIII_WEB_PERF_REQUEST_COUNTS",label,stage,json.dumps(dict(counts)),flush=True)
        result["comparison"]={k:{"p50_delta_ms":round(result["candidate"]["measurements"][k]["p50_ms"]-v["p50_ms"],2),"p95_delta_ms":round(result["candidate"]["measurements"][k]["p95_ms"]-v["p95_ms"],2)} for k,v in result["baseline"]["measurements"].items()}
    finally:
        server.shutdown()
        args.evidence.write_text(json.dumps(result,indent=2))
    assert len(result.get("comparison",{}))==5
    print("EXPERIENCE_PERFORMANCE_PAIRED_EVIDENCE",json.dumps(result["comparison"]))
    print("XVIII_WEB_PERF_SUMMARY",json.dumps({label:{k:{a:v[a] for a in ("n","p50_ms","p95_ms")} for k,v in result[label]["measurements"].items()} for label in ("baseline","candidate")}))

if __name__=="__main__":main()
