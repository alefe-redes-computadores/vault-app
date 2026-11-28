'use strict';
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),assert=require('node:assert/strict');
const root=process.cwd(),ts=require(path.join(root,'node_modules','typescript'));
function realLoad(file,deps={}){
 const full=path.join(root,file);
 const output=ts.transpileModule(fs.readFileSync(full,'utf8'),{fileName:full,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 const m=new Module(full);m.filename=full;m.paths=Module._nodeModulePaths(path.dirname(full));
 m.require=id=>{if(Object.hasOwn(deps,id))return deps[id];throw Error('Unexpected dependency '+id+' in '+file);};m._compile(output,full);return m.exports;
}
const catalog=realLoad('lib/medication-catalog/regulatory.ts');
const visual=realLoad('lib/medication-regulatory-visual.ts',{'@/lib/medication-catalog/regulatory':catalog});
const projection=realLoad('lib/medications/regulatory-copy-ux360.ts',{'../medication-regulatory-visual':visual});
const evidence=realLoad('lib/health-intelligence/pharmalens-reconciliation-p6.ts');
const med={id:'qa-pipeline',user_id:'qa-u',person_id:'qa-p',nome:'QA MED',tipo_receita:'azul'};
const ref={regulatoryIdentity:{referenceType:'substance'},regulatoryRules:[{prescriptionModelCode:'notificacao_a',prescriptionModel:'Notificação A',vaultPrescriptionType:'amarela',regulatoryClass:'QA A',sources:[{label:'ANVISA — QA pipeline',authority:'anvisa'}]}]};
const profile={...visual.resolveMedicationRegulatoryVisual(med,ref,new Date('2026-11-28T12:00:00Z')),referenceIdentity:'compatible',reviewReasons:['presentation-review'],identifiedIngredients:['QA substância']};
const copy=projection.regulatoryCopyUX360(profile,false,{declaredType:'azul'});
const description=projection.medicationRegulatoryKnowledgeText(profile,'azul');
assert.equal(copy.listRailOrigin,'catalog-review');assert.equal(copy.official,false);assert.equal(copy.declarationConflict,true);
assert.match(description,/Amarela · cat\./);assert.match(description,/ANVISA — QA pipeline/);assert.match(description,/Notificação azul/);assert.match(description,/Não comprova validade/);
const rec=evidence.reconcileMedicationP6({medication:med,documents:[],renewals:[],userId:'qa-u',personId:'qa-p',regulatory:profile});
assert.match(rec.regulatoryLabel,/Notificação A · catálogo/);assert.notEqual(rec.regulatoryStatus,'official_exact');assert.ok(rec.records.some(r=>r.kind==='declared'&&r.note.includes('azul')));
const divergent={...profile,referenceIdentity:'possible_divergence',reviewReasons:['identity-divergence']};
const rejected=projection.regulatoryCopyUX360(divergent,false,{declaredType:'azul'});
assert.equal(rejected.listRailOrigin,'declared');assert.equal(rejected.catalogClass,undefined);
assert.ok(!JSON.stringify(evidence.reconcileMedicationP6({medication:med,documents:[],renewals:[],userId:'qa-u',personId:'qa-p',regulatory:divergent})).includes('QA pipeline'));
console.log('PIPELINE_PHARMALENS_PASS',JSON.stringify({description,regulatoryStatus:rec.regulatoryStatus,regulatoryLabel:rec.regulatoryLabel}));
const encoded=JSON.stringify(description);
function runExisting(file,append){
 const full=path.join(root,file),m=new Module(full);m.filename=full;m.paths=Module._nodeModulePaths(path.dirname(full));
 m._compile(fs.readFileSync(full,'utf8')+'\n'+append,full);
}
runExisting('scripts/test-vault-brain-v7-universal.cjs',`
const qaRealDescription=${encoded};
const qaPipelineBrain=dossier.prepareBrainV7Dossier({report:r,userId:'u1',personId:'p1',medications:fixture.medications,acquisitions:fixture.acquisitions,rationales:[],regulatoryDescriptions:{base:qaRealDescription,foreign:'QA_FOREIGN_REGULATORY_DO_NOT_LEAK'}});
assert.ok(qaPipelineBrain.includes(qaRealDescription)&&!qaPipelineBrain.includes('QA_FOREIGN_REGULATORY_DO_NOT_LEAK'));
assert.ok(read(ui).includes('medicationRegulatoryKnowledgeText')&&read(ui).includes('regulatoryDescriptions'));
console.log('PIPELINE_BRAIN_PASS');
`);
runExisting('scripts/test-vault-ci360-m3-p3.cjs',`
const qaRealDescription=${encoded};
const qaPipelineCare=med.buildMedicalDossierP3({...args(c),careflow,regulatoryDescriptions:{'med-1':qaRealDescription,'med-other':'QA_FOREIGN_REGULATORY_DO_NOT_LEAK'}});
assert.ok(qaPipelineCare.rows.some(r=>r.sourceId==='med-1'&&r.detail.includes(qaRealDescription)));
assert.ok(!qaPipelineCare.rows.some(r=>r.sourceId==='d-ok'&&r.detail.includes(qaRealDescription)));
assert.ok(!JSON.stringify(qaPipelineCare).includes('QA_FOREIGN_REGULATORY_DO_NOT_LEAK'));
assert.ok(read('app/saude/careflow/modo-medico/page.tsx').includes('medicationRegulatoryKnowledgeText')&&read('app/saude/careflow/modo-medico/page.tsx').includes('regulatoryDescriptions'));
console.log('PIPELINE_CAREFLOW_PASS');
`);
