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

  // Pre-signing gate (H-MASTER-R2): positive & negative proofs that signing is unreachable without exact-SHA green.
  const repoRoot=path.resolve(__dirname,'..');
  ok(policy.evaluateSigningGate({runs:certRuns,expectedSha:sha}).preSigningGate==='DC15','DC15 gate pré-assinatura aprova SHA certificado');
  const signingCli=JSON.parse(execFileSync('node',[path.join(__dirname,'vault-android-release-policy.cjs'),'check-signing',sha,certF],{encoding:'utf8'}));
  ok(signingCli.ok===true&&signingCli.sha===sha,'DC15 CLI check-signing aprova SHA certificado');

  const runSigningPipeline=(runsObj,expected=sha)=>{
    const rf=writeJson(`sig-runs-${tests}-${Math.random().toString(16).slice(2)}.json`,runsObj);
    const sentinel=path.join(cliDir,`sig-reached-${tests}-${Math.random().toString(16).slice(2)}`);
    let code=0;
    try{
      execFileSync('bash',['-c','bash scripts/vault-check-pre-signing-gate.sh && touch "$1"','_',sentinel],{
        cwd:repoRoot,
        env:{...process.env,VAULT_EXPECTED_SHA:expected,VAULT_SIGNING_GATE_RUNS_FILE:rf,VAULT_SIGNING_GATE_SKIP_GIT_MATCH:'1'},
        stdio:'pipe',
      });
    }catch(e){code=e.status||1;}
    return {code,signingReached:fs.existsSync(sentinel)};
  };

  const mergeSha='c'.repeat(40);
  const posPipe=runSigningPipeline(certRuns,sha);
  ok(posPipe.code===0&&posPipe.signingReached===true,'DC15 pré-assinatura positivo alcança etapa seguinte somente com ambos workflows verdes no SHA');
  for(const [label,runsObj,targetSha] of [
    ['runs ausentes no SHA',{workflow_runs:[]},sha],
    ['SHA da branch certificado sem certificação do merge SHA',certRuns,mergeSha],
    ['guardian-xxi reprovado (failure)',{workflow_runs:[{...certRuns.workflow_runs[0],conclusion:'failure'},certRuns.workflow_runs[1]]},sha],
    ['guardian-xxii ignorado (skipped)',{workflow_runs:[certRuns.workflow_runs[0],{...certRuns.workflow_runs[1],conclusion:'skipped'}]},sha],
    ['guardian-xxi em execução (in_progress)',{workflow_runs:[{...certRuns.workflow_runs[0],status:'in_progress',conclusion:null},certRuns.workflow_runs[1]]},sha],
    ['guardian-xxii cancelado (cancelled)',{workflow_runs:[certRuns.workflow_runs[0],{...certRuns.workflow_runs[1],conclusion:'cancelled'}]},sha],
    ['repositório estrangeiro',{workflow_runs:[{...certRuns.workflow_runs[0],head_repository:{full_name:'attacker/vault-app'}},certRuns.workflow_runs[1]]},sha],
  ]){
    const res=runSigningPipeline(runsObj,targetSha);
    ok(res.code!==0&&res.signingReached===false,`DC15 pré-assinatura negativo (${label}) bloqueia antes da etapa de assinatura`);
  }

  const buildWf=fs.readFileSync(path.join(repoRoot,'.github/workflows/build-android.yml'),'utf8');
  const fWf=fs.readFileSync(path.join(repoRoot,'.github/workflows/guardian-xxi-phase-f.yml'),'utf8');
  const gWf=fs.readFileSync(path.join(repoRoot,'.github/workflows/guardian-xxii-phase-g-focused.yml'),'utf8');
  const certifyPos=buildWf.indexOf('  certify-gate:');
  const buildJobPos=buildWf.indexOf('  build:');
  const gateStepPos=buildWf.indexOf('vault-check-pre-signing-gate.sh',buildJobPos);
  const keystorePos=buildWf.indexOf('VAULT_DEBUG_KEYSTORE_BASE64',buildJobPos);
  const gradlePos=buildWf.indexOf('./gradlew clean assembleDebug',buildJobPos);
  ok(certifyPos>0&&certifyPos<buildJobPos&&!buildWf.slice(certifyPos,buildJobPos).includes('VAULT_DEBUG_KEYSTORE_BASE64')&&buildWf.includes('needs: certify-gate'),'build-android.yml protege job build com certify-gate sem acesso à keystore');
  ok(gateStepPos>buildJobPos&&gateStepPos<keystorePos&&keystorePos<gradlePos,'gate pré-assinatura dentro de build antecede keystore e assembleDebug');
  ok(buildWf.includes('workflow_dispatch:')&&fWf.includes('branches: [main,')&&fWf.includes('workflow_dispatch:')&&gWf.includes('branches: [main,')&&gWf.includes('workflow_dispatch:')&&gWf.includes("github.ref_name == 'main'"),'certificação não circular em main e workflow_dispatch sem dependência de assinatura');
  ok(!fWf.includes('VAULT_DEBUG_KEYSTORE_BASE64')&&!gWf.includes('VAULT_DEBUG_KEYSTORE_BASE64'),'workflows de certificação sem acesso à keystore');
}finally{fs.rmSync(cliDir,{recursive:true,force:true});}
console.log(`VAULT PROMOTE360 POLICY: ${tests}/${tests} provas sintéticas, sem qualquer publicação.`);
