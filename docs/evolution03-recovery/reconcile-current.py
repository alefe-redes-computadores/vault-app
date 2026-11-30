#!/usr/bin/env python3
"""Recover exact R26 from certified envelope, then reconcile onto a pinned current host.
No execution of product, no database connection, no publication. Fail closed on path drift."""
import pathlib as P, hashlib, json, os, subprocess, sys, shutil, zipfile, tarfile, importlib, importlib.util
root=P.Path(sys.argv[1]); stage=root/'stage'; lab=root/'payload-r24'; host=root/'host'; cand=root/'candidate-r26'; target=P.Path(sys.argv[2]); output=P.Path(sys.argv[3])
sys.path.insert(0,str(stage/'r20'))
import reconcile as r
mat=importlib.import_module('r25-materialize')
def require(ok,msg):
    if not ok: raise RuntimeError(msg)
def sha(b): return hashlib.sha256(b).hexdigest()
def verify_zip(src,dest,manifest):
    with zipfile.ZipFile(src) as z:
        require(z.testzip() is None,'zip CRC')
        rows=z.read(manifest).decode().splitlines()
        for line in rows:
            h,n=line.split(maxsplit=1); n=n.removeprefix('./'); r.safe_path(n); require(sha(z.read(n))==h,n)
        for n in z.namelist():r.safe_path(n)
        dest.mkdir();z.extractall(dest)
        return len(rows)
require(sha((root/'input.zip').read_bytes())=='8eb5ba484a547aca71e15af18ca45094abbcebcf9881ac7b202af91e13356bd7','input hash')
# Stage already extracted and checked by shell before import.
require(verify_zip(stage/'reference/payload-r24.zip',lab,'CI-SHA256SUMS.txt')==440,'nested manifest count')
spec=importlib.util.spec_from_file_location('reanchor_review',lab/'tools/reanchor-review-tree.py');reanchor=importlib.util.module_from_spec(spec);spec.loader.exec_module(reanchor)
initial=r.filemap(host); receipt=json.loads((stage/'reference/r25-materialization.json').read_text())
require(sha((stage/'reference/r25-materialization.json').read_bytes())=='b8ba7e5c77be64d6df6ecbd9cf159cace4efdfc5fbbe5693ce566d2793078df5','receipt hash')
rawrows={q['path']:q for q in json.loads((stage/'reference/r191-reanchor.json').read_text())['receipts']}
rows={q['path']:q for q in receipt['rows']};allow={q['path']:q for q in json.loads((lab/'ALLOWLIST.json').read_text())['changes']}
require(set(rows)==set(rawrows)==set(allow) and len(rows)==102,'allowlist')
shutil.copytree(host,cand)
def write(dest,k,d,mode):
    p=dest/k
    if d is None:p.unlink()
    else:p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(d);p.chmod(0o755 if mode=='100755' else 0o644)
for k,q in rows.items():
    raw=rawrows[k];a=r.read(lab/'patch/preimage',k);b=r.read(lab/'patch/postimage',k);h=r.read(host,k)
    require(r.digest(a)==allow[k]['pre_sha256'] and r.digest(b)==allow[k]['post_sha256'] and r.digest(h)==q['host_sha256'],k)
    if k in ('lib/db/index.ts','lib/types.ts'):
        require(r.blob(h)==mat.COLLISIONS[k] and reanchor.additive_delta(k,a)==b,k)
        d=r.dexie_proposal(h) if k=='lib/db/index.ts' else r.types_proposal(h)
    else:
        require(r.digest(h)==raw['target_pre_sha256'] and r.blob(h)==raw['target_pre_git_blob'],k)
        if raw['decision']=='exact-preimage':require(a==h,k);d=b
        elif k==reanchor.DOSSIER:d=reanchor.reviewed_dossier(a,b,h)
        elif k in reanchor.HOST_LOADERS:d=reanchor.reviewed_loader(k,a,b,h)
        else:raise RuntimeError(k)
        require(r.digest(d)==raw['candidate_post_sha256'] and r.blob(d)==raw['candidate_post_git_blob'],k)
    require(r.digest(d)==q['post_sha256'],k)
    write(cand,k,d,receipt['expected_tree'].get(k,[None,'100644'])[1])
final=r.filemap(cand);require(final=={k:tuple(v) for k,v in receipt['expected_tree'].items()} and len(final)==2605,'certified exact tree')
base=r.filemap(target); expected={}
for line in (root/'main.tree').read_text().splitlines():
    meta,k=line.split('\t',1);mode,kind,blob=meta.split();require(kind=='blob',k);expected[k]=(blob,mode)
require(base==expected,'target tracked file map')
overlap=[]; records=[]
for k in sorted(rows):
    if base.get(k)==initial.get(k): d=r.read(cand,k); decision='exact-preimage'
    elif base.get(k)==final.get(k):continue
    else:
        require(all(k in x for x in (base,initial,final)),k+' non-text collision')
        p=subprocess.run(['git','merge-file','-p',str(target/k),str(host/k),str(cand/k)],capture_output=True)
        require(p.returncode==0,k+' conflict');d=p.stdout;decision='reviewed-disjoint-text';overlap.append(k)
    write(target,k,d,final.get(k,[None,'100644'])[1])
    records.append({'path':k,'decision':decision,'sha256':r.digest(d)})
require(overlap==['lib/m3/medical-dossier-p3.ts','scripts/test-vault-ci360-m3-p3.cjs','scripts/vault-m2-test-alias-preload.cjs'],'unexpected overlaps')
# Explicitly retain existing alias map in historical exact resolver too. Main added four aliases;
# historical branch of preload exits before original map, so extend only reviewed exact TS targets.
p=target/'scripts/vault-macro03-historical-alias-resolver.cjs'
s=p.read_text(); needle="'@/lib/careflow-m2/withdrawal-coherence']"
require(s.count(needle)==1,'resolver preimage')
s=s.replace(needle,"'@/lib/careflow-m2/withdrawal-coherence','@/lib/health/medication-reference-fit-stb','@/lib/medication-intelligence/normalize','@/lib/medications/catalog-presentation','@/lib/medication-catalog/authority']")
p.write_text(s)
# Review independent branch safety; preserve main configuration, disable only candidate deployment.
p=target/'vercel.json';config=json.loads(p.read_text()); enabled=config['git']['deploymentEnabled']
require(isinstance(enabled,dict),'unexpected Vercel config')
enabled['vault/macro03-vital-gold-20261130']=False
p.write_text(json.dumps(config,ensure_ascii=False,indent=2)+'\n')
actual=r.filemap(target);allowed=set(rows)|{'vercel.json'}
changed={k for k in base.keys()|actual.keys() if base.get(k)!=actual.get(k)}
require(changed==allowed,'unexpected product paths '+str(changed^allowed))
require(len(actual)==2658,'unexpected file count')
require('return null;' in (target/'lib/vital/nutrition-f2/release-capability.ts').read_text(),'release barrier missing')
require((target/'lib/export.ts').read_bytes()==(host/'lib/export.ts').read_bytes(),'export drift: privacy review required')
# Main release registration remains intact, but historical V63 contracts must be a subset.
import re
def contracts(p):
    s=p.read_text();m=re.search(r'const\s+contracts\s*=\s*\[([\s\S]*?)\];',s);require(m is not None,'V63 list');return set(re.findall(r'"(scripts/[A-Za-z0-9_./-]+\.(?:cjs|mjs|js))"',re.sub(r'//[^\n]*','',m.group(1))))
a=contracts(cand/'scripts/test-v63-release-gate.mjs');b=contracts(target/'scripts/test-v63-release-gate.mjs')
require(a<=b,'lost historical contracts '+str(a-b))
output.write_text(json.dumps({'status':'R26_EXACT_RECONCILED_NOT_CERTIFIED','base_files':len(base),'product_files':len(actual),'paths':sorted(changed),'overlaps':overlap,'records':records,'historical_contracts':len(a),'current_contracts':len(b),'deployment_disabled':True,'release_barrier':'null','export_privacy':'UNCHANGED_PENDING_PRIVACY_REVIEW'},indent=2)+'\n')
print(output.read_text())
