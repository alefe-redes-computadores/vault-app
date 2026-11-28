#!/usr/bin/env python3
"""Independent read-only comparison against the recovered certified R4 artifact.
Does not replace the current candidate behavior gate, current R4 controls, or Guardian review.
"""
import argparse, hashlib, json, math, statistics, zipfile
from pathlib import Path

R4_SHA = '5d76df41dfae7f2c3607eb18454aa5bf6fe64afd'
R4_TREE = '3817f3b2ddd7b9f7d6d8dbd9d9769642476cad27'
R4_ZIP_SHA256 = '26c6a5bee466384a9c49099a5c9a6e039ecf00501484a464ef1fc74d54c87af9'
R4_JSON_SHA256 = 'c04ec922bb420bf25aff27e6691f1e930d38240c9f127998dff77f429368da75'
FIXTURES = {'normal','zero','conflict','unit','negative','ignored','sos','long','review','taken'}
CELLS = [(f'{width}-{authority}', scale, mode) for width in (320,360,390,430) for authority in ('legacy','premium') for scale in ('1','1.25') for mode in ('compact','comfort')]

def sha256(path):
    h=hashlib.sha256()
    with open(path,'rb') as f:
        for chunk in iter(lambda:f.read(1024*1024),b''):h.update(chunk)
    return h.hexdigest()

def require(condition,message):
    if not condition:raise AssertionError(message)

def measures(report,key,scale,mode):
    data=report['cases'][key][scale][mode]
    require(set(data['cards'])==FIXTURES,f'fixture set differs: {key}/{scale}/{mode}')
    require(data['top']['overflow'] is False,f'viewport overflow: {key}/{scale}/{mode}')
    first=data['top']['first']['y'];heights={k:v['card']['height'] for k,v in data['cards'].items()}
    require(isinstance(first,(int,float)) and math.isfinite(first),f'invalid first Y: {key}/{scale}/{mode}')
    require(all(isinstance(v,(int,float)) and math.isfinite(v) and v>0 for v in heights.values()),f'invalid heights: {key}/{scale}/{mode}')
    return first,heights

def compare(before,after,expected_candidate):
    require(before['sha']==R4_SHA and before['phase']=='before','baseline identity mismatch')
    require(before['status']=='PASS' and before['failures']=={},'historical raw baseline must be clean')
    reference=before['geometryReference'];require(reference['status']=='PASS' and reference['rawBehaviorStatus']=='PASS' and reference['geometryCells']==32 and reference['requiredGeometryCells']==32 and not reference['errors'] and not reference['historicalDrawerFailures'],'invalid R4 reference')
    ds=[d for v in before['cases'].values() for d in v.get('drawer_diagnostics',{}).values()]
    require(len(ds)==48 and all(d.get('result')=='PASS' and d.get('receiptSelected') is True for d in ds),'historical drawer checks incomplete')
    require(after['sha']==expected_candidate and after['phase']=='after','candidate identity mismatch')
    require(set(before['cases'])==set(after['cases'])=={k for k,_,_ in CELLS},'context set differs')
    failures=[];cells=[]
    for key,scale,mode in CELLS:
        try:
            by,bh=measures(before,key,scale,mode);ay,ah=measures(after,key,scale,mode)
            deltas={k:ah[k]-bh[k] for k in sorted(FIXTURES)}
            dy=ay-by;dm=statistics.median(ah.values())-statistics.median(bh.values());mx=max(deltas.values());limit=18*float(scale)+2
            row={'context':key,'scale':scale,'density':mode,'first_y_delta':dy,'median_height_delta':dm,'maximum_individual_delta':mx,'individual_limit':limit,'card_delta_px':deltas}
            errors=[label for ok,label in ((dy<=2,'header grew'),(dm<=2,'median height grew'),(mx<=limit,'individual card grew')) if not ok]
            row['errors']=errors;cells.append(row)
            if errors:failures.append({'cell':[key,scale,mode],'errors':errors})
        except Exception as exc:failures.append({'cell':[key,scale,mode],'errors':[str(exc)]})
    return {'comparison_status':'PASS' if len(cells)==32 and not failures else 'FAIL','candidate_sha':expected_candidate,'r4_sha':R4_SHA,'r4_tree':R4_TREE,'tolerances':{'first_y_max_delta':2,'median_max_delta':2,'individual_max_delta':'18*scale+2'},'cells':cells,'failures':failures,'current_candidate_raw_status':after['status'],'current_candidate_failures':after['failures'],'important':'Geometry-only cross-check against certified immutable R4. No candidate behavior failure or current-reference failure is waived. A PASS does not authorize release.'}

def main():
    p=argparse.ArgumentParser();p.add_argument('--historical',type=Path,required=True);p.add_argument('--candidate-artifact',type=Path,required=True);p.add_argument('--candidate-sha',required=True);p.add_argument('--out',type=Path,required=True);a=p.parse_args()
    require(sha256(a.historical)==R4_ZIP_SHA256,'historical ZIP checksum mismatch')
    with zipfile.ZipFile(a.historical) as z:
        raw=z.read('before/measurements.json');require(hashlib.sha256(raw).hexdigest()==R4_JSON_SHA256,'historical JSON checksum mismatch');before=json.loads(raw)
    with zipfile.ZipFile(a.candidate_artifact) as z:
        matches=[n for n in z.namelist() if n.rstrip('/').endswith('after/measurements.json')];require(len(matches)==1,'candidate after report missing/ambiguous');after=json.loads(z.read(matches[0]))
    result=compare(before,after,a.candidate_sha);a.out.write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n');print(result['comparison_status'],len(result['cells']),len(result['failures']));raise SystemExit(result['comparison_status']!='PASS')
if __name__=='__main__':main()
