#!/usr/bin/env python3
"""Synthetic Chromium readiness evidence, independent of waitUntil=load.
Never change app code or capture clinical data. Raw timings contain no URLs,
tokens, user identifiers, DOM text, or backend request contents.
"""
import argparse,copy,json,math,statistics,threading,time
from collections import Counter
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright
import qa_browser as q
import qa_h01_h04 as h

INIT = r"""(() => {
 if(location.pathname !== '/') return;
 const state={nav:null,frame:null,longtasks:[],sampled:false};
 Object.defineProperty(window,'__xviiiReady',{value:state,configurable:false});
 if(window.PerformanceObserver) {
  try { const observer=new PerformanceObserver(list=>{
   for(const entry of list.getEntries())state.longtasks.push({start:entry.startTime,duration:entry.duration});
  });observer.observe({type:'longtask',buffered:true}); }catch{}
 }
 const visible=()=>{
  const n=document.querySelector('nav[aria-label="Navegação principal"]');
  if(!n||!n.isConnected||!n.getClientRects().length)return false;
  const r=n.getBoundingClientRect(),s=getComputedStyle(n);
  return r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none'&&Number(s.opacity)>0;
 };
 const observe=()=>{
  if(state.nav===null&&visible()){
   state.nav=performance.now();
   requestAnimationFrame(()=>requestAnimationFrame(()=>{
    if(visible()){state.frame=performance.now();}
    else {state.nav=null;state.frame=null;requestAnimationFrame(observe);}
   }));
  }
  if(state.nav===null)requestAnimationFrame(observe);
 };
 // Run from first document frame, independent of browser load and Playwright.
 requestAnimationFrame(observe);
})();"""
METRICS="""() => {
 const s=window.__xviiiReady,n=performance.getEntriesByType('navigation')[0];
 if(!s||s.nav===null||s.frame===null||!n)throw Error('missing independent readiness');
 const resources=performance.getEntriesByType('resource');
 const loaded=resources.filter(e=>e.responseEnd>0&&e.responseEnd<=s.frame);
 const scripts=loaded.filter(e=>e.initiatorType==='script'||(e.name.includes('/_next/static/')&&e.name.split('?')[0].endsWith('.js')));
 const scriptUnique=new Map(scripts.map(e=>[e.name,e]));
 const before=s.longtasks.filter(e=>e.start<s.frame);
 return {nav_visible_ms:s.nav,nav_frame_ms:s.frame,load_end_ms:n.loadEventEnd,
         dom_interactive_ms:n.domInteractive,dom_content_loaded_ms:n.domContentLoadedEventEnd,
         load_or_frame_ms:Math.max(s.frame,n.loadEventEnd),
         longtask_count:before.length,longtask_duration_ms:before.reduce((a,e)=>a+Math.max(0,Math.min(s.frame,e.start+e.duration)-e.start),0),
         script_resources:scriptUnique.size,script_decoded_bytes:[...scriptUnique.values()].reduce((a,e)=>a+e.decodedBodySize,0),
         script_transfer_bytes:[...scriptUnique.values()].reduce((a,e)=>a+e.transferSize,0),
         resources_before_frame:loaded.length,
         last_script_end_ms:Math.max(0,...scripts.map(e=>e.responseEnd)),
         font_resources:loaded.filter(e=>/\\.woff2?(?:\\?|$)/.test(e.name)).length};
}"""
def stats(v):
 ordered=sorted(v)
 return {'n':len(v),'p50':round(statistics.median(v),3),'p95':round(ordered[math.ceil(len(v)*.95)-1],3)}
def run(browser,root,rounds):
 q.ROOT=root.resolve()
 ctx=q.new_context(browser,390)
 ctx.add_init_script(INIT)
 page=ctx.new_page()
 session=ctx.new_cdp_session(page)
 session.send('Performance.enable')
 def cdp():
  return {e['name']:e['value'] for e in session.send('Performance.getMetrics')['metrics']}
 observations=[]
 requests=Counter()
 def classify(req):
  if req.resource_type in ('script','stylesheet','font','document'):requests[req.resource_type]+=1
 page.on('request',classify)
 try:
  q.login(page);h.seed_fixture(page)
  for i in range(rounds+3):
   page.goto(q.ORIGIN+'/');q.wait_nav(page)
   requests.clear()
   before=cdp()
   start=time.perf_counter_ns()
   page.reload(wait_until='commit',timeout=60000)
   page.wait_for_function('window.__xviiiReady?.frame != null',timeout=60000)
   q.wait_nav(page)
   # DOM readiness is stamped independently; waiting for load cannot move it.
   # CDP process metrics are paired around this point, not around load.
   after=cdp()
   wall=(time.perf_counter_ns()-start)/1e6
   counts=dict(requests)
   page.wait_for_load_state('load',timeout=60000)
   row=page.evaluate(METRICS)
   if not (0<row['nav_visible_ms']<=row['nav_frame_ms'] and row['load_end_ms']>0):
    raise AssertionError('invalid independent readiness observation')
   row['harness_wall_ms']=wall
   row['observed_requests']=counts
   for key in ('ScriptDuration','TaskDuration','LayoutDuration','RecalcStyleDuration'):
    a,b=before.get(key),after.get(key)
    row['cdp_'+key+'_ms']=(b-a)*1000 if a is not None and b is not None and b>=a else None
   if i>=3:observations.append(row)
  return observations
 finally:ctx.close()
def main():
 p=argparse.ArgumentParser()
 p.add_argument('--baseline',type=Path,required=True);p.add_argument('--candidate',type=Path,required=True)
 p.add_argument('--baseline-sha',required=True);p.add_argument('--sha',required=True);p.add_argument('--evidence',type=Path,required=True)
 args=p.parse_args()
 h.fixtures(datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat())
 for n in range(1,121):
  q.TABLES['documents'].append({'id':h.uid(8,n),'user_id':q.USER,'person_id':q.PERSON_A,'category_id':'pessoal','type':'rg','title':'QA PERF Documento '+str(n),'metadata':{},'attachments':[],'is_favorite':False,'created_at':f'2026-11-27T12:{n//60:02d}:{n%60:02d}.000Z','updated_at':q.NOW,'synced':True})
 fixture=copy.deepcopy(q.TABLES)
 args.evidence.parent.mkdir(parents=True,exist_ok=True)
 server=q.ThreadingHTTPServer(('127.0.0.1',8765),q.Server);threading.Thread(target=server.serve_forever,daemon=True).start()
 result={'baseline_sha':args.baseline_sha,'candidate_sha':args.sha,'synthetic':True,'order':[],'blocks':{'baseline':[],'candidate':[]},'limitations':['Independent two-frame visible navigation marker, not full clinical data readiness or device startup.','CDP differences may include other work in renderer or resets; null deltas excluded, not counted as zero.','Long task/resource timing is observational, not causal. Transfer bytes may be zero for cached resources.','Identical synthetic fixture and same browser runner; no production traffic.']}
 try:
  with sync_playwright() as pw:
   browser=pw.chromium.launch(headless=True)
   for block in range(4):
    for side in (('baseline','candidate') if block%2==0 else ('candidate','baseline')):
     q.TABLES.clear();q.TABLES.update(copy.deepcopy(fixture));q.AUTH_EVENTS.clear();q.NETWORK_EVENTS.clear()
     rows=run(browser,args.baseline if side=='baseline' else args.candidate,6)
     assert len(rows)==6
     result['blocks'][side].append(rows);result['order'].append([block,side])
     print('XVIII_READY_BLOCK',block,side,json.dumps({k:stats([r[k] for r in rows]) for k in ('nav_visible_ms','nav_frame_ms','load_end_ms','longtask_duration_ms','script_decoded_bytes')}),flush=True)
   browser.close()
  summary={}
  for side,blocks in result['blocks'].items():
   rows=[r for b in blocks for r in b];assert len(rows)==24
   summary[side]={k:stats([r[k] for r in rows if isinstance(r[k],(int,float))]) for k in rows[0] if any(isinstance(r[k],(int,float)) for r in rows)}
  result['summary']=summary
  result['delta']={k:{'p50':round(summary['candidate'][k]['p50']-v['p50'],3),'p95':round(summary['candidate'][k]['p95']-v['p95'],3)} for k,v in summary['baseline'].items() if k in summary['candidate']}
  print('XVIII_INDEPENDENT_READINESS_SUMMARY',json.dumps(summary),flush=True)
  print('XVIII_INDEPENDENT_READINESS_DELTA',json.dumps(result['delta']),flush=True)
 finally:
  server.shutdown();args.evidence.write_text(json.dumps(result,indent=2)+'\n')
if __name__=='__main__':main()
