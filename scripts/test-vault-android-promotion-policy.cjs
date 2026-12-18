#!/usr/bin/env node
'use strict';
/** Hermetic adversarial tests for promotion policy. Never calls GitHub or handles secrets. */
const assert=require('node:assert/strict');
const policy=require('./vault-android-release-policy.cjs');
const repo='alefe-redes-computadores/vault-app';
const sha='94cf39fb99c00875b0c21f97dff75224e09cd6f9';
const later='f'.repeat(40),id=45219364674,artifactId=14840033542;
const run={id,run_number:2211,head_sha:sha,head_branch:'main',head_repository:{full_name:repo},
  status:'completed',conclusion:'success',event:'push',path:'.github/workflows/build-android.yml'};
const original={id:artifactId,name:'Vault-App-debug',size_in_bytes:18000000,expired:false,
  expires_at:'2999-12-30T16:00:00Z',digest:'sha256:'+('a'.repeat(64)),
  archive_download_url:`https://api.github.com/repos/${repo}/actions/artifacts/${artifactId}/zip`,
  workflow_run:{id,head_sha:sha,head_branch:'main'}};
const artifacts={artifacts:[original]};
const certRuns={workflow_runs:[
  {id:9001,path:'.github/workflows/guardian-xxi-phase-f.yml',head_sha:sha,head_repository:{full_name:repo},event:'push',status:'completed',conclusion:'success'},
  {id:9002,path:'.github/workflows/guardian-xxii-phase-g-focused.yml',head_sha:sha,head_repository:{full_name:repo},event:'push',status:'completed',conclusion:'success'}
]};
const evaluate=(r=run,a=artifacts,options={})=>policy.evaluate({run:r,artifacts:a,certificationRuns:certRuns,expectedRunId:id,expectedSha:sha,mainSha:sha,...options});
let tests=0;const ok=(cond,message)=>{assert.ok(cond,message);console.log('PROMOTE360 OK '+(++tests)+': '+message)};
const rejects=(f,msg)=>{assert.throws(f,/VAULT_RELEASE_STOP/,msg);ok(true,msg)};
ok(evaluate().tag==='vault-android-b2211','tag deriva do run original, não da promotora');
rejects(()=>evaluate({...run,conclusion:'failure'}),'Action falha recusada');
rejects(()=>evaluate({...run,status:'in_progress'}),'Action ainda rodando recusada');
rejects(()=>evaluate({...run,head_sha:later}),'SHA divergente recusado');
rejects(()=>evaluate({...run,head_branch:'feature'}),'branch não principal recusada');
rejects(()=>evaluate({...run,head_repository:{full_name:'malicioso/repo'}}),'repo incorreto recusado');
rejects(()=>evaluate({...run,path:`${repo}/.github/workflows/evil.yml@refs/heads/main`}), 'workflow de origem errado recusado');
rejects(()=>evaluate({...run,path:'.github/workflows/build-android.yml.bak'}), 'sufixo malicioso no workflow recusado');
rejects(()=>evaluate({...run,path:'prefix/.github/workflows/build-android.yml'}), 'prefixo arbitrário no workflow recusado');
rejects(()=>evaluate({...run,path:`${repo}/.github/workflows/build-android.yml@refs/heads/main`}), 'formato não retornado pela API real não aceito por engano');
ok(evaluate({...run,path:'.github/workflows/build-android.yml'}).build===2211, 'formato real da API do run #2211 aceito, com identidade completa');
rejects(()=>evaluate({...run,id:id+1}),'run ID divergente recusado');
rejects(()=>evaluate(run,{artifacts:[]}), 'sem artefato recusado');
rejects(()=>evaluate(run,{artifacts:[original,original]}),'duplicado recusado');
rejects(()=>evaluate(run,{artifacts:[{...original,expired:true}]}),'artefato vencido recusado');
rejects(()=>evaluate(run,{artifacts:[{...original,expires_at:'2000-01-01T00:00:00Z'}]}),'prazo passado recusado');
rejects(()=>evaluate(run,{artifacts:[{...original,digest:'invalid'}]}),'ZIP sem digest recusado');
rejects(()=>evaluate(run,{artifacts:[{...original,workflow_run:{...original.workflow_run,id:id+2}}]}),'proveniência de run divergente recusada');
rejects(()=>evaluate(run,{artifacts:[{...original,archive_download_url:'https://evil.example/apk.zip'}]}),'URL fora do GitHub recusada');
rejects(()=>evaluate(run,artifacts,{mainSha:later}),'main avançada sem aprovação recusada');
rejects(()=>evaluate(run,artifacts,{mainSha:later,allowStale:true,approvedStaleSha:'a'.repeat(40)}),'aprovação stale de SHA diferente recusada');
ok(evaluate(run,artifacts,{mainSha:later,allowStale:true,approvedStaleSha:sha}).tag==='vault-android-b2211','stale com SHA explicitamente aprovado aceito');
const releaseBody=`VAULT_VERSION=1.2.0\nVAULT_BUILD=2195\nVAULT_COMMIT=${later}\nVAULT_APK_SHA256=${'b'.repeat(64)}\nVAULT_APP_ID=com.alefejohsefe.vault\nVAULT_CERT_SHA256=${'c'.repeat(64)}\n`;
const latest={draft:false,prerelease:false,tag_name:'vault-android-b2195',body:releaseBody,
  target_commitish:later,assets:[{name:'Vault-App.apk',browser_download_url:`https://github.com/${repo}/releases/download/vault-android-b2195/Vault-App.apk`}]};
ok(policy.parseRelease(latest).build===2195,'release anterior íntegra como manifesto');
rejects(()=>policy.parseRelease({...latest,draft:true}),'draft recusado');
rejects(()=>policy.parseRelease({...latest,body:releaseBody.replace('VAULT_BUILD=2195','VAULT_BUILD=2211')}),'build diferente da tag recusado');
rejects(()=>policy.parseRelease({...latest,assets:[]}), 'release sem APK recusada');
rejects(()=>policy.parseRelease({...latest,body:releaseBody.replace('VAULT_APK_SHA256='+('b'.repeat(64)),'VAULT_APK_SHA256=INVALID')}), 'digest da release anterior inválido recusado');
rejects(()=>evaluate(run,artifacts,{certificationRuns:undefined}),'DC15 sem lista de workflows no SHA recusado');
rejects(()=>evaluate(run,artifacts,{certificationRuns:{workflow_runs:[certRuns.workflow_runs[0]]}}),'DC15 workflow guardian-xxii-phase-g-focused ausente no SHA recusado');
rejects(()=>evaluate(run,artifacts,{certificationRuns:{workflow_runs:[certRuns.workflow_runs[1]]}}),'DC15 workflow guardian-xxi-phase-f ausente no SHA recusado');
rejects(()=>evaluate(run,artifacts,{certificationRuns:{workflow_runs:[{...certRuns.workflow_runs[0],head_sha:later},certRuns.workflow_runs[1]]}}),'DC15 SHA divergente em guardian-xxi recusado');
rejects(()=>evaluate(run,artifacts,{certificationRuns:{workflow_runs:[certRuns.workflow_runs[0],{...certRuns.workflow_runs[1],status:'in_progress',conclusion:null}]}}),'DC15 workflow incompleto recusado');
rejects(()=>evaluate(run,artifacts,{certificationRuns:{workflow_runs:[{...certRuns.workflow_runs[0],status:'completed',conclusion:'cancelled'},certRuns.workflow_runs[1]]}}),'DC15 workflow cancelado recusado');
rejects(()=>evaluate(run,artifacts,{certificationRuns:{workflow_runs:[{...certRuns.workflow_runs[0],status:'completed',conclusion:'failure'},certRuns.workflow_runs[1]]}}),'DC15 workflow reprovado recusado');
rejects(()=>evaluate(run,artifacts,{certificationRuns:{workflow_runs:[certRuns.workflow_runs[0],{...certRuns.workflow_runs[1],status:'completed',conclusion:'skipped'}]}}),'DC15 workflow ignorado recusado');
rejects(()=>evaluate(run,artifacts,{certificationRuns:{workflow_runs:[{...certRuns.workflow_runs[0],head_repository:{full_name:'malicioso/repo'}},certRuns.workflow_runs[1]]}}),'DC15 workflow de repositório estrangeiro recusado');
const gateOut=evaluate(run,artifacts,{certificationRuns:{workflow_runs:[
  {...certRuns.workflow_runs[0],id:9000,conclusion:'failure'},
  certRuns.workflow_runs[0],
  certRuns.workflow_runs[1]
]}});
ok(gateOut.certificationGates['.github/workflows/guardian-xxi-phase-f.yml'].conclusion==='success'&&gateOut.certificationGates['.github/workflows/guardian-xxii-phase-g-focused.yml'].headSha===sha,'DC15 gates independentes por SHA aprovam somente run concluída com sucesso');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{execFileSync}=require('node:child_process');
const cliDir=fs.mkdtempSync(path.join(os.tmpdir(),'vault-promote-cli-'));
try{
  const writeJson=(name,val)=>{const p=path.join(cliDir,name);fs.writeFileSync(p,JSON.stringify(val));return p;};
  const runF=writeJson('run.json',run),artF=writeJson('art.json',artifacts),latF=writeJson('latest.json',latest),certF=writeJson('sha-runs.json',certRuns);
  const out=JSON.parse(execFileSync('node',[path.join(__dirname,'vault-android-release-policy.cjs'),'check',runF,artF,latF,String(id),sha,sha,'0','',certF],{encoding:'utf8'}));
  ok(out.certificationGates['.github/workflows/guardian-xxi-phase-f.yml'].conclusion==='success'&&out.tag==='vault-android-b2211','DC15 CLI check aprova apenas com certificação completa no SHA');
  assert.throws(()=>execFileSync('node',[path.join(__dirname,'vault-android-release-policy.cjs'),'check',runF,artF,latF,String(id),sha,sha,'0',''],{stdio:'pipe'}),'DC15 CLI check recusa ausência do arquivo de runs no SHA');
  ok(true,'DC15 CLI check recusa sem sha-runs.json');
}finally{fs.rmSync(cliDir,{recursive:true,force:true});}
console.log(`VAULT PROMOTE360 POLICY: ${tests}/${tests} provas sintéticas, sem qualquer publicação.`);
