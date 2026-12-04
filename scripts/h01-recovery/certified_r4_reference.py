#!/usr/bin/env python3
"""Immutable historical measurement projection, not a new historical browser run.
Only the certified R4 artifacts are accepted. The candidate must pass every
original assertion, and each geometry cell is compared to both measured sources.
"""
import argparse, hashlib, json, math, statistics, zlib
from pathlib import Path

R4='5d76df41dfae7f2c3607eb18454aa5bf6fe64afd'
TREE='3817f3b2ddd7b9f7d6d8dbd9d9769642476cad27'
ARCHIVE=Path(__file__).with_name('reference-r4.json.zlib')
PACKED_SHA='157386824c810ea3b1bfd7e151982b82e1f13bcb9a06e474144b39c7c959e66c'
RAW_SHA='4d1473202f86e2bc41808976d7a5878073cd5d80463fdb94d831ac4778096d5e'
CARDS=['conflict','ignored','long','negative','normal','review','sos','taken','unit','zero']
CELLS=[(f'{w}-{a}',str(s),m) for w in (320,360,390,430) for a in ('legacy','premium') for s in (1,1.25) for m in ('compact','comfort')]
DRAWERS={f'{k}-{m}-drawer-{f}' for k,_,m in CELLS for f in ('normal','zero','unit')}
HISTORICAL={'320-premium-comfort-drawer-unit','360-legacy-comfort-drawer-normal','390-premium-comfort-drawer-unit','430-legacy-comfort-drawer-unit'}

def require(ok,msg):
    if not ok: raise AssertionError(msg)

def sha(data): return hashlib.sha256(data).hexdigest()

def load():
    packed=ARCHIVE.read_bytes()
    require(sha(packed)==PACKED_SHA,'reference compressed identity')
    raw=zlib.decompress(packed)
    require(sha(raw)==RAW_SHA,'reference raw identity')
    j=json.loads(raw)
    require(j['schema']=='vault-h01-r4-immutable-reference-v1' and j['historicalSha']==R4 and j['historicalTree']==TREE,'reference authority')
    require(j['cleanStatus']=='PASS' and j['historicalRawStatus']=='FAIL','raw historical status must remain distinct')
    require(j['cleanGeometryReference']=={'status':'PASS','rawBehaviorStatus':'PASS','geometryCells':32,'requiredGeometryCells':32,'historicalDrawerFailures':[],'errors':[]},'clean reference not certified')
    require(j['rawGeometryReference']['status']=='FAIL' and j['rawGeometryReference']['geometryCells']==32,'raw measured reference incomplete')
    require(j['unit']=='1/64 CSS px' and j['cardOrder']==CARDS and [tuple(x) for x in j['cells']]==CELLS,'reference cell identity')
    require(j['source']['certificateRun']==47439555634 and j['certificate']['status']=='PASS' and j['certificate']['candidateDrawerChecks']==48 and j['certificate']['referenceComparisons']==64 and j['certificate']['candidateIndependentFailures']==[],'historical certificate not complete')
    failures=j['historicalFailures']
    require(len(failures)==4 and {f['key'] for f in failures}==HISTORICAL,'historical failure identity')
    for f in failures:
        require('Actual value: false' in f['error'] and 'aria-selected' in f['error'] and 'Receita' in f['error'],'historical click signature changed')
        require(f['diagnostic']['result']=='FAIL','historical failure cannot be rewritten as pass')
    causal=j['causal']
    require(causal['status']=='PASS' and len(causal['results'])==8,'causal historical proof missing')
    for key in HISTORICAL:
        matches=[v for v in causal['results'] if v['key']==key]
        require({(v['source'],v['observed']) for v in matches}=={('old','RESET_TO_FICHA_REPRODUCED'),('current','RECEITA_AND_DOCUMENT_ASSERTIONS_PRESERVED')} and all(v['forcedParentCommits']==3 and v['reopenDefault']=='PASS' for v in matches),'causal historical control mismatch')
    require(len(j['cleanDrawerProof'])==48 and {v[0] for v in j['cleanDrawerProof']}==DRAWERS,'clean drawer coverage')
    for k,linked,date,at_open,after,result,selected,stage in j['cleanDrawerProof']:
        fixture=k.rsplit('-',1)[1]
        require(linked is (fixture=='normal') and result=='PASS' and selected is True and stage=='details' and isinstance(date,str) and (date=='Não informada' if fixture=='unit' else date=='04/12/2026') and type(at_open) is int and type(after) is int,'clean drawer assertion evidence '+k)
    for label in ('cleanGeometry','historicalGeometry'):
        rows=j[label]
        require(len(rows)==32 and all(len(row)==11 and all(type(v) is int and v>0 for v in row) for row in rows),'geometry values '+label)
    # Both separately measured matrices are retained, even when values agree.
    return j

def materialize(j):
    cases={}
    for (key,scale,mode),row in zip(CELLS,j['cleanGeometry']):
        cases.setdefault(key,{}).setdefault(scale,{})[mode]={
            'top':{'first':{'y':row[0]/64},'overflow':False},
            'cards':{kind:{'card':{'height':height/64}} for kind,height in zip(CARDS,row[1:])}}
    for key,linked,date,at_open,after,result,selected,stage in j['cleanDrawerProof']:
        case='-'.join(key.split('-')[:2])
        cases[case].setdefault('drawer_diagnostics',{})[key]={'expectedLinked':linked,'expectedDate':date,'cardDocumentMarkersAtOpen':at_open,'cardDocumentMarkersAfter':after,'result':result,'receiptSelected':selected,'receiptAssertionStage':stage}
    return {'phase':'before','sha':R4,'status':j['cleanStatus'],'failures':{},'cases':cases,
            'geometryReference':j['cleanGeometryReference'],'referenceArchive':{'kind':'projection of immutable real Chromium evidence','rawSha256':RAW_SHA,'sources':j['source'],'historicalRawStatus':j['historicalRawStatus'],'historicalFailures':j['historicalFailures']}}

def compare(j,cur,expected):
    require(cur['phase']=='after' and cur['sha']==expected and cur['status']=='PASS' and cur['failures']=={} and cur['productionWrites']==0,'candidate must pass all actual export assertions')
    require(cur['baselineReference']==j['cleanGeometryReference'],'candidate did not use certified clean reference')
    require(len(cur['comparisonCells'])==32 and {tuple(v) for v in cur['comparisonCells']}==set(CELLS),'candidate comparison coverage')
    require(set(cur['cases'])=={k for k,_,_ in CELLS},'candidate case coverage')
    for k in sorted(DRAWERS):
        d=cur['cases']['-'.join(k.split('-')[:2])]['drawer_diagnostics'][k]
        require(d['result']=='PASS' and d['receiptSelected'] is True and d['receiptAssertionStage']=='details' and d['expectedLinked'] is k.endswith('-normal'),'candidate drawer evidence '+k)
    rows=[]
    for index,(key,scale,mode) in enumerate(CELLS):
        data=cur['cases'][key][scale][mode]
        require(data['definitiveErrors']==[] and data['top']['overflow'] is False and set(data['cards'])==set(CARDS),'candidate geometry '+key)
        for label in ('cleanGeometry','historicalGeometry'):
            b=j[label][index]
            y=data['top']['first']['y']-b[0]/64
            heights={k:data['cards'][k]['card']['height'] for k in CARDS}
            require(all(type(v) in (int,float) and math.isfinite(v) and v>0 for v in heights.values()),'candidate height')
            med=statistics.median(heights.values())-statistics.median(v/64 for v in b[1:])
            delta={k:round(heights[k]-v/64,2) for k,v in zip(CARDS,b[1:])}
            require(all(math.isfinite(v) for v in (y,med,*delta.values())),'nonfinite geometry')
            require(y<=2 and med<=2 and max(delta.values())<=18*float(scale)+2,'geometry regression '+str((key,scale,mode,label,y,med,delta)))
            rows.append({'key':key,'scale':scale,'mode':mode,'reference':label,'delta_first_y':y,'delta_median':med,'card_delta_px':delta})
    require(len(rows)==64,'dual reference coverage')
    return {'status':'PASS','candidateSha':expected,'referenceSha256':RAW_SHA,'historicalRawStatus':'FAIL','cleanRawStatus':'PASS','candidateDrawerChecks':48,'comparisonCells':32,'referenceComparisons':64,'measurements':rows}

def main():
    a=argparse.ArgumentParser()
    a.add_argument('action',choices=('prepare','compare'))
    a.add_argument('--output',type=Path,required=True)
    a.add_argument('--candidate',type=Path)
    a.add_argument('--sha')
    args=a.parse_args()
    j=load()
    if args.action=='prepare':
        out=materialize(j)
        print('H01_R4_IMMUTABLE_REFERENCE_PASS 32/32 measured cells, 48 clean drawer proofs; historical failures retained')
    else:
        require(args.candidate is not None and args.sha,'candidate identity required')
        out=compare(j,json.loads(args.candidate.read_text()),args.sha)
        print('H01_R4_DUAL_COMPARISON_PASS 64/64; strict candidate 48/48 drawers')
    args.output.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')

if __name__=='__main__':main()
