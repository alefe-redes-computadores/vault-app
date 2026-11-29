#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),resolve=Module._resolveFilename,old=Module._extensions['.ts'];
Module._resolveFilename=function(request,...rest){return resolve.call(this,request.startsWith('@/')?path.join(root,request.slice(2)):request,...rest)};
Module._extensions['.ts']=(m,file)=>m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
try{
const {activeHomeBrainPriority,continuityAlreadyPresented}=require('../lib/home/experience-brain-priority.ts');
const {brainContextTitle}=require('../lib/health-intelligence/brain-context-title.ts');
const {medicationHistoryView,medicationListPresentation}=require('../lib/health-intelligence/medication-list-presentation.ts');
const {groupExperienceCompose}=require('../lib/navigation/experience-compose-groups.ts');
const {getComposeOptions}=require('../lib/navigation/bottom-nav-compose.ts');
const now='2026-11-29T15:00:00Z';
const base={person_id:'p',state:'active',lane:'now',family:'medication',first_detected_at:now,last_detected_at:now,episode:1,occurrences:1,severity_rank:100,material_fingerprint:'x'};
const item=(id,severity,extra={})=>({...base,key:id,insight_id:id,snapshot:{titulo:id,mensagem:id,gravidade_seguranca:severity,kind:'alert',categoria:'estoque',urgencia:'alta',confianca:'alta',amostra:1,evidencias:[],fontes_internas:[],fontes_externas:[]},...extra});
const records=[item('important','importante'),item('critical','critica'),item('resolved','critica',{state:'resolved'}),item('snooze','critica',{snoozed_until:'2026-11-30T00:00:00Z'}),item('monitor','critica',{state:'monitoring'}),item('foreign','critica',{person_id:'other'}),item('dismissed','critica',{feedback:'dismissed'}),item('attention','atencao')];
assert.deepEqual(activeHomeBrainPriority(records,'p',now).map(x=>x.insight_id),['critical','important']);
assert.deepEqual(activeHomeBrainPriority(records,'other',now).map(x=>x.insight_id),['foreign']);assert.equal(activeHomeBrainPriority(records,null,now).length,0);
assert.deepEqual(activeHomeBrainPriority([item('critical','critica',{episode:2}),item('critical','critica')],'p',now).length,1);
assert.equal(records.length,8);
const meds=[{id:'a',user_id:'owner',person_id:'p',nome:'Alfa'},{id:'b',user_id:'owner',person_id:'p',nome:'Beta'},{id:'c',user_id:'other',person_id:'p',nome:'Gama'},{id:'d',user_id:'owner',person_id:'other',nome:'Delta'},{id:'e',user_id:'owner',person_id:'p',nome:'Não citado'}];
const ctx={userId:'owner',personId:'p',medicamentos:meds,tratamentos:[],consultas:[],exames:[],cirurgias:[]};
const specific=item('specific','critica');specific.snapshot={...specific.snapshot,titulo:'Tomadas registradas',mensagem:'Alfa e Beta em 24 horas. Gama e Delta também aparecem no texto; isto não confirma reação.',entidade_tipo:'medicamento',entidade_id:'a',entidade_ids:['a','b','c','d','e'],periodo_dias:1};
const before=JSON.stringify(specific);assert.equal(brainContextTitle(specific,ctx,'owner','p'),'Tomadas registradas — Alfa · Beta');assert.equal(JSON.stringify(specific),before);
assert.equal(brainContextTitle(specific,ctx,'other','p'),specific.snapshot.titulo);assert.equal(brainContextTitle(specific,ctx,'owner','other'),specific.snapshot.titulo);
assert.equal(brainContextTitle({...specific,snapshot:{...specific.snapshot,titulo:'Alfa e Beta',entidade_ids:['a','b']}},ctx,'owner','p'),'Alfa e Beta');
assert.equal(brainContextTitle({...specific,snapshot:{...specific.snapshot,entidade_tipo:undefined}},ctx,'owner','p'),specific.snapshot.titulo);
assert.equal(brainContextTitle({...specific,snapshot:{...specific.snapshot,entidade_id:undefined,entidade_ids:undefined}},ctx,'owner','p'),specific.snapshot.titulo);
assert.equal(medicationHistoryView({status:'descontinuado',tipo_uso:'sos'}),true);
assert.equal(medicationHistoryView({status:'descontinuado',tipo_uso:'continuo'}),true);
assert.equal(medicationHistoryView({status:'ativo',tipo_uso:'temporario',data_fim:'2020-01-01'}),false);
assert.equal(medicationHistoryView({status:'ativo',suspenso:true}),false);
assert.equal(medicationHistoryView({}),false);
assert.match(medicationListPresentation('encerrados','Alfa',1).title,/Busca · Histórico/);
const medPage=fs.readFileSync('app/saude/medicamentos/page.tsx','utf8');
assert.ok(medPage.includes('if (medicationFilter === "encerrados") return medicationHistoryView(item.med)')&&medPage.includes('if (medicationHistoryView(item.med) || item.isSuspenso) return false')&&medPage.includes('(unifiedList || showDescontinuados) ?')&&!medPage.includes('<ClinicalCollectionGroup id="medicamentos-suspensos"'));
assert.ok(medPage.includes('Registrar uso já ocorrido')&&medPage.includes('setQuickDoseMedId(med.id!)')&&medPage.includes('medicationSearchMatches.has(item)'));
const c={medicamentoId:'m',level:'attention',careStage:'stock_review',actionHref:'/saude/medicamentos/detalhes?id=m'};
const a={id:'stock-m',kind:'estoque',level:'atencao',href:c.actionHref};
assert.equal(continuityAlreadyPresented(c,[a]),true);assert.equal(continuityAlreadyPresented({...c,level:'urgent'},[a]),false);assert.equal(continuityAlreadyPresented(c,[{...a,level:'urgente'}]),false);assert.equal(continuityAlreadyPresented(c,[{...a,href:'/saude/medicamentos/detalhes?id=other'}]),false);assert.equal(continuityAlreadyPresented({...c,careStage:'prescription_needed'},[a]),false);
for(const route of ['/','/hoje','/saude','/saude/medicamentos','/saude/rede','/documentos','/mais','/financeiro']){
 const options=getComposeOptions(route,new URLSearchParams()), groups=groupExperienceCompose(options),actual=groups.flatMap(g=>g.options);
 assert.deepEqual(actual.map(x=>x.id).sort(),options.map(x=>x.id).sort(),route);
 assert.equal(new Set(actual.map(x=>x.id)).size,actual.length,route);
 for(const o of actual)assert.equal(o,options.find(x=>x.id===o.id),'same destination object');
}
const unknown=Array.from({length:6},(_,i)=>({id:'new-'+i}));assert.deepEqual(groupExperienceCompose(unknown).flatMap(g=>g.options),unknown);
const shell=fs.readFileSync('app/page.tsx','utf8'),center=fs.readFileSync('components/home/HomeCommandCenter.tsx','utf8'),sectionNav=fs.readFileSync('components/home/HomeSectionNav.tsx','utf8');
assert.ok(shell.includes('id="home-organizacao-secao"')&&!shell.includes('id="home-organizacao"')&&center.includes('id="home-organizacao"')&&sectionNav.includes('id:"home-organizacao-secao"'),'unique outer anchor, stable disclosure identity and navigation');
const toggle=fs.readFileSync('components/home/HomeEssentialToggleM118.tsx','utf8');
assert.ok(/const complete = \(\) => \{[\s\S]*?window\.dispatchEvent\(new Event\(EVENT\)\);[\s\S]*?\};/.test(toggle),'external complete request broadcasts to all consumers');
const nav=fs.readFileSync('components/BottomNav.tsx','utf8'),home=fs.readFileSync('app/page.tsx','utf8'),quick=fs.readFileSync('components/saude/QuickDoseModal.tsx','utf8');
assert.ok(nav.includes('groupExperienceCompose(composeOptions)')&&nav.includes('visibleComposeOptions.map(')&&nav.includes('handleComposeOptionPress(')&&nav.includes('aria-expanded={composeGroup===group.id}'));
assert.ok(home.indexOf('data-vault-experience-brain-priority')<home.indexOf('<HomeCommandCenter')&&home.includes('remainingBrainHighlights.map(')&&home.includes('promotedBrainIds.has(item.id)'));
assert.ok(quick.indexOf('aria-label="Quantidade e unidade da dose"')<quick.indexOf('aria-label="Unidade e movimentação"')&&quick.indexOf('aria-label="Unidade e movimentação"')<quick.indexOf('aria-label="Horário da dose"'));
assert.ok(quick.includes('unitDraftSnapshot(unitDraft)')&&quick.includes('handleSalvar()')&&quick.includes('handleDecreaseQuantity')&&quick.includes('handleIncreaseQuantity'));
for(const file of ['app/page.tsx','components/BottomNav.tsx','components/saude/QuickDoseModal.tsx'])assert.equal(ts.createSourceFile(file,fs.readFileSync(file,'utf8'),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX).parseDiagnostics.length,0,file);
console.log('EXPERIENCE_ORGANIZATION_PASS: active priority, closed/deferred/foreign exclusion, exact dedup, complete FAB destination partition, quantity/unit/CTA contracts');
}finally{Module._resolveFilename=resolve;if(old)Module._extensions['.ts']=old;else delete Module._extensions['.ts'];}
