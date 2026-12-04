#!/usr/bin/env python3
"""Complete only the previously blocked R4 comparisons against immutable B2380 evidence."""
import argparse,json,math,statistics
from pathlib import Path
import qa_h01_recovery as q
def req(ok,msg):
    if not ok: raise AssertionError(msg)
def read(p): return json.loads(p.read_text())
def main():
    a=argparse.ArgumentParser()
    a.add_argument('--original',type=Path,required=True)
    a.add_argument('--reference',type=Path,required=True)
    a.add_argument('--output',type=Path,required=True)
    args=a.parse_args()
    raw=read(args.original/'before'/'measurements.json')
    candidate=read(args.original/'after'/'measurements.json')
    fresh=read(args.reference)
    req(raw['sha']==q.R4_SHA and raw['phase']=='before','wrong historical source')
    req(candidate['sha']=='00dd88803b178311291aa5abce4ac4b039c4b1cf' and candidate['phase']=='after','wrong candidate identity')
    req(raw['status']=='FAIL' and set(raw['failures'])=={'390-legacy-compact-drawer-zero'},'unexpected original baseline failure')
    req(raw['geometryReference']['geometryCells']==32,'original baseline incomplete')
    diag=raw['cases']['390-legacy']['drawer_diagnostics']['390-legacy-compact-drawer-zero']
    req(diag['result']=='FAIL' and diag['selectedTabs']==['Ficha'] and diag['indexedDB']=={'matching':[]} and diag['realClockControl']['status']=='PASS','unexpected old failure signature')
    req(candidate['status']=='FAIL' and set(candidate['failures'])=={'baseline','comparisonCoverage'} and candidate['comparisonCells']==[],'candidate has independent failures or different coverage')
    status=dict(line.split('\t') for line in (args.original/'after'/'status.tsv').read_text().splitlines())
    req(status=={'npm':'0','m136':'0','directed':'0','macro02':'0','stability':'0','font-compat':'0','build':'0','static':'0','chromium':'1','design':'0'},'unexpected original step status')
    # The complete fresh historical execution must actually pass every drawer and all
    # other assertions. Do not classify a historical failure as a passing click.
    req(fresh['sha']==q.R4_SHA and fresh['phase']=='before' and fresh['status']=='PASS' and fresh['failures']=={},'fresh historical raw behavior not clean')
    q.h.NAMES.update(review='QA MEDICAMENTO REVISAO',taken='QA MEDICAMENTO TOMADO')
    fresh_ref=q.baseline_geometry_reference(fresh)
    req(fresh_ref['status']=='PASS' and fresh_ref==fresh['geometryReference'] and fresh_ref['geometryCells']==32,'fresh reference incomplete')
    cells=q.reference_cells()
    req(len(cells)==32,'coverage changed')
    result=[]
    for key,scale,mode in sorted(cells):
        old=raw['cases'][key][scale][mode]
        new=fresh['cases'][key][scale][mode]
        current=candidate['cases'][key][scale][mode]
        req(old['top']['overflow'] is False and new['top']['overflow'] is False and current['top']['overflow'] is False,'overflow '+key)
        req(set(old['cards'])==set(new['cards'])==set(current['cards'])==set(q.h.NAMES),'incomplete card matrix '+key)
        req(current['definitiveErrors']==[],'candidate definitive error '+key)
        # Check both the original, fully measured anchored-clock geometry AND fresh
        # clean reference. The old geometry cannot certify behavior on its own.
        for label,base in [('archived_anchored',old),('fresh_real_clock',new)]:
            y=current['top']['first']['y']-base['top']['first']['y']
            median=statistics.median(g['card']['height'] for g in current['cards'].values())-statistics.median(g['card']['height'] for g in base['cards'].values())
            cards={k:round(current['cards'][k]['card']['height']-base['cards'][k]['card']['height'],2) for k in current['cards']}
            req(all(math.isfinite(v) for v in [y,median,*cards.values()]),'nonfinite geometry')
            # Exactly the original no-downgrade limits, no new tolerance.
            req(y<=2,'header grew '+str((key,scale,mode,label,y)))
            req(median<=2,'median grew '+str((key,scale,mode,label,median)))
            req(max(cards.values())<=18*float(scale)+2,'card grew '+str((key,scale,mode,label,cards)))
            result.append({'key':key,'scale':scale,'mode':mode,'reference':label,'delta_first_y':y,'delta_median':median,'card_delta_px':cards})
    req(len(result)==64,'missing comparisons')
    args.output.write_text(json.dumps({'status':'PASS','candidateSha':candidate['sha'],'originalRawBehavior':'FAIL','freshRawBehavior':'PASS','candidateOriginalStatus':'FAIL','candidateIndependentFailures':[],'comparisonCells':32,'referenceComparisons':64,'measurements':result},ensure_ascii=False,indent=2)+'\n')
    print('H01_RESIDUAL_R4_COMPARISON_PASS 32/32 against both references; original raw failure retained; no candidate assertions waived',flush=True)
if __name__=='__main__':main()
