#!/usr/bin/env python3
"""Summarize existing synthetic startup evidence without executing builds.
Navigation timing is observational: readiness minus a navigation milestone is
not a React/auth duration, and missing/zero timings are not zero cost.
"""
import json,math,statistics,sys
from pathlib import Path
root=Path(sys.argv[1])
cases={
 "phase":("86660d329587e0b85a52de56fec547c178fc7b73","47564a6541d0a8d886044d951488ebc9023bd684"),
 "auth":("b797ba348bc54750fb40a8ee4243a7b8d73d11fb","5733c38e9a7ee2a60fc4216a25b2e040afaa732f"),
 "profile":("49108db285bb425c28f5fee1ea22ed229cc99607","cdfc0410072dea6509edf242c6b3d4b94bf34e2a"),
}
def stats(values):
 values=sorted(x for x in values if isinstance(x,(float,int)) and math.isfinite(x))
 if not values:return {"n":0}
 return {"n":len(values),"p50":round(statistics.median(values),2),"p95":round(values[math.ceil(len(values)*.95)-1],2)}
def corr(a,b):
 if len(a)<4 or not statistics.stdev(a) or not statistics.stdev(b):return None
 return round(statistics.correlation(a,b),3)
result={}
for label,identity in cases.items():
 paths=list((root/label).rglob("performance.json"))
 assert len(paths)==1,(label,paths)
 value=json.loads(paths[0].read_text())
 assert (value["baseline_sha"],value["candidate_sha"])==identity,(label,"identity")
 assert value["synthetic"] is True
 out={}
 for side in ("baseline","candidate"):
  observations=[]
  blocks=value["blocks"][side]
  assert len(blocks)==4
  block_stats=[]
  for block in blocks:
   elapsed=block["measurements"]["authenticated_reload"]["samples_ms"]
   timing=block["reload_navigation"]
   assert len(elapsed)==len(timing)==6
   for duration,nav in zip(elapsed,timing):
    observations.append((duration,nav or {}))
   block_stats.append(stats(elapsed))
  assert len(observations)==24
  stages={}
  for stage in ("response_start","dom_interactive","dom_content_loaded","load_end"):
   pairs=[(duration,nav.get(stage)) for duration,nav in observations if isinstance(nav.get(stage),(int,float)) and nav[stage]>0]
   stages[stage]={"observed":stats([m for _,m in pairs]),"readiness_minus_milestone":stats([d-m for d,m in pairs]),"correlation_with_readiness":corr([d for d,_ in pairs],[m for _,m in pairs])}
  out[side]={"reload":stats([d for d,_ in observations]),"blocks":block_stats,"navigation_timing":stages}
 out["differences"]={}
 for stage in ("response_start","dom_interactive","dom_content_loaded","load_end"):
  a=out["baseline"]["navigation_timing"][stage]["observed"]
  b=out["candidate"]["navigation_timing"][stage]["observed"]
  if a["n"] and b["n"]:
   out["differences"][stage]={"p50_delta_ms":round(b["p50"]-a["p50"],2),"p95_delta_ms":round(b["p95"]-a["p95"],2),"n_baseline":a["n"],"n_candidate":b["n"]}
 result[label]=out
 print("XVIII_STARTUP_STAGE_READBACK",label,json.dumps(out),flush=True)
(root/"summary.json").write_text(json.dumps({"cases":result,"limits":["Navigation milestone observations only, not proof of causal auth or render cost.","Timing after reload includes browser and harness wait behavior.","No device or live backend evidence. No production data."]},indent=2)+"\n")
