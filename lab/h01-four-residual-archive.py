import argparse,json,math,statistics
from pathlib import Path
def require(ok,msg):
    if not ok: raise AssertionError(msg)
def read(p):return json.loads(p.read_text())
p=argparse.ArgumentParser();p.add_argument('--failed',type=Path,required=True);p.add_argument('--approved',type=Path,required=True);p.add_argument('--original',type=Path,required=True);p.add_argument('--output',type=Path,required=True);a=p.parse_args()
old=read(a.failed/'before/measurements.json');cur=read(a.failed/'after/measurements.json');ref=read(a.original/'fresh/measurements.json');cert=read(a.approved/'comparison.json')
keys={'320-premium-comfort-drawer-unit','360-legacy-comfort-drawer-normal','390-premium-comfort-drawer-unit','430-legacy-comfort-drawer-unit'}
require(old['sha']=='5d76df41dfae7f2c3607eb18454aa5bf6fe64afd' and old['status']=='FAIL' and set(old['failures'])==keys,'unexpected historical failures')
require(old['geometryReference']['geometryCells']==32,'historical geometry incomplete')
for k in keys:
    e=old['failures'][k];require("Actual value: false" in e and 'aria-selected' in e and 'Receita' in e,'unexpected failure '+k)
require(cur['sha']=='d627992d9ad82e354bb000f35f4a0765f080b997' and cur['status']=='FAIL' and set(cur['failures'])=={'baseline','comparisonCoverage'} and cur['comparisonCells']==[],'independent candidate failure')
require(ref['sha']==old['sha'] and ref['status']=='PASS' and ref['failures']=={} and ref['geometryReference']['status']=='PASS','reference not clean')
require(cert['status']=='PASS' and cert['candidateSha']=='00dd88803b178311291aa5abce4ac4b039c4b1cf' and cert['comparisonCells']==32 and cert['referenceComparisons']==64,'approved certificate identity')
status=dict(line.split('\t') for line in (a.failed/'after/status.tsv').read_text().splitlines())
require(status=={'npm':'0','m136':'0','directed':'0','macro02':'0','stability':'0','font-compat':'0','build':'0','static':'0','chromium':'1','design':'0'},'candidate step failures')
rows=[]
for width in (320,360,390,430):
 for auth in ('legacy','premium'):
  key=f'{width}-{auth}'
  for mode in ('compact','comfort'):
   for fixture in ('normal','zero','unit'):
    d=cur['cases'][key]['drawer_diagnostics'][f'{key}-{mode}-drawer-{fixture}']
    require(d['result']=='PASS' and d['receiptSelected'] is True and d['receiptAssertionStage']=='details','candidate drawer failed '+key)
   for scale in (1,1.25):
    s=str(scale);c=cur['cases'][key][s][mode];require(c['definitiveErrors']==[] and c['top']['overflow'] is False,'candidate geometry invalid')
    for label,source in [('failed_run_measured_R4',old),('approved_clean_R4',ref)]:
     b=source['cases'][key][s][mode]
     require(set(b['cards'])==set(c['cards']) and len(c['cards'])==10 and b['top']['overflow'] is False,'card matrix')
     y=c['top']['first']['y']-b['top']['first']['y'];m=statistics.median(g['card']['height'] for g in c['cards'].values())-statistics.median(g['card']['height'] for g in b['cards'].values())
     ds={k:round(g['card']['height']-b['cards'][k]['card']['height'],2) for k,g in c['cards'].items()}
     require(all(math.isfinite(v) for v in (y,m,*ds.values())),'nonfinite')
     require(y<=2 and m<=2 and max(ds.values())<=18*scale+2,'geometry regression '+str((key,s,mode,label,y,m,ds)))
     rows.append(dict(key=key,scale=s,mode=mode,reference=label,header=y,median=m,cards=ds))
require(len(rows)==64,'comparison coverage')
a.output.write_text(json.dumps(dict(status='PASS',historicalRawStatus='FAIL',historicalFailures=sorted(keys),candidateOriginalStatus='FAIL',candidateIndependentFailures=[],candidateDrawerChecks=48,comparisonCells=32,referenceComparisons=64,measurements=rows),indent=2)+'\n')
print('H01_FOUR_RESIDUAL_ARCHIVE_PASS: four historical failures preserved, 48 candidate drawers passed, 32/32 cells against both measured references')
