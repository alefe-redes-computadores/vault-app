#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),Module=require('node:module');
let n=0;const ok=(v,m)=>{assert.ok(v,'M147 P1: '+m);n++;};
const read=x=>fs.readFileSync(x,'utf8');
const source=read('lib/home/home-agenda-m147.ts');
const parsed=ts.createSourceFile('lib/home/home-agenda-m147.ts',source,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
ok(parsed.parseDiagnostics.length===0,'parse helper');
const m=new Module('m147home',module);m._compile(ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,'m147home');const x=m.exports;
for(const [data,horario,today,now,want] of [
 ['2026-11-12','17:00','2026-11-13','20:28','pendente_anterior'],
 ['2026-11-13','17:38','2026-11-13','20:28','horario_passado'],
 ['2026-11-13','22:00','2026-11-13','20:28','ainda_hoje'],
 ['2026-11-13','20:28','2026-11-13','20:28','horario_passado'],
 ['2026-11-13',null,'2026-11-13','20:28','sem_horario'],
 ['2026-11-13','25:61','2026-11-13','20:28','sem_horario'],
 ['2026-11-14','17:00','2026-11-13','20:28','data_futura'],
 ['2026-02-30','17:00','2026-11-13','20:28','sem_horario'],
 ])ok(x.homeAgendaBucketM147({data,horario},today,now)===want,'classificação '+want);
const rows=[{id:'later',data:'2026-11-13',horario:'22:00'},{id:'unknown',data:'2026-11-13'},{id:'past',data:'2026-11-13',horario:'17:38'},{id:'old',data:'2026-11-12',horario:'08:00'},{id:'again',data:'2026-11-13',horario:'22:00'}];
const ordered=x.sortHomeWithdrawalsM147(rows,'2026-11-13','20:28');
ok(ordered.map(r=>r.id).join(',')==='old,past,later,again,unknown','ordenação estável com todas as retiradas');
ok(rows.map(r=>r.id).join(',')==='later,unknown,past,old,again','nenhuma mutação no input');
const counts=x.homeAgendaCountsM147(rows,'2026-11-13','20:28');
ok(counts.pendenteAnterior===1&&counts.horarioPassado===1&&counts.aindaHoje===2&&counts.semHorario===1,'contagem de relógio exata');
const alerts=[{id:'same',kind:'sus',level:'atencao',href:'/saude/retiradas/detalhes?id=with1',title:'Retirada'},{id:'critical',kind:'sus',level:'urgente',href:'/saude/retiradas/detalhes?id=with1'},{id:'overdue',kind:'sus',level:'vencido',href:'/saude/retiradas/detalhes?id=with1'},{id:'stock',kind:'estoque',level:'atencao',href:'/saude/retiradas/detalhes?id=with1'},{id:'another',kind:'sus',level:'atencao',href:'/saude/retiradas/detalhes?id=with2'},{id:'external',kind:'sus',level:'ok',href:'https://evil.invalid/saude/retiradas/detalhes?id=with1'},{id:'med',kind:'sus',level:'ok',href:'/saude/medicamentos/detalhes?id=with1'}];
const aliases=x.mergeExactWithdrawalAliasesM147([{id:'with1'}],alerts);
ok(aliases.aliasIds.size===1&&aliases.aliasIds.has('same'),'só mesmíssima retirada identificada');
ok(aliases.byWithdrawal.get('with1')?.length===1,'resumo de alias preserva detalhe');
for(const id of ['critical','overdue','stock','another','external','med'])ok(!aliases.aliasIds.has(id),'nunca ocultar evidência distinta '+id);
ok(x.mergeExactWithdrawalAliasesM147([],alerts).aliasIds.size===0,'sem retirada visível, nenhum alias');
const home=read('app/page.tsx'),gate=read('scripts/test-v63-release-gate.mjs');
for(const p of ['app/page.tsx']){const parsed=ts.createSourceFile(p,home,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);ok(parsed.parseDiagnostics.length===0,'TSX parse Home');}
for(const key of ['VAULT_M147_P1_AGENDA','homeAgendaCountsM147(','sortHomeWithdrawalsM147(','mergeExactWithdrawalAliasesM147(','homeAgendaBucketM147(','selectHomeAttentionP4R3(operationalAlerts, resumoContextual, aliasesRetiradaM147.aliasIds)','id="home-compromissos"','id="home-atencao"','id="home-brain"','HomeAttentionRail alerts={visibleOperationalAlerts}','<HomeDoseQuantityFollowUp','<HomeBrainEvidenceGroup','withReturnTarget(`/saude/retiradas/detalhes?id=${retirada.id}`, "/")','VAULT_M144_HOME_ENTRY'])ok(home.includes(key),'integração preservada '+key);
ok(home.indexOf('<HomeMedicationAccess ')>home.indexOf('<HomeDailyHero ')&&home.indexOf('<HomeMedicationAccess ')<home.indexOf('id="home-atencao"')&&home.indexOf('id="home-atencao"')<home.indexOf('id="home-brain"')&&home.indexOf('id="home-brain"')<home.indexOf('mode="primary"')&&home.indexOf('mode="primary"')<home.indexOf('id="home-compromissos"')&&home.includes('homeBrainPriorityVisible=activePriorityBrain.slice(0,3)'),'Guardian XIV: rotina, medicamentos, atenção, Brain limitado, acessos e agenda');
ok(home.includes('retiradasAgendaM147.slice(0, 3).map(renderRetiradaAgendaP7)')&&home.includes('retiradasAgendaM147.length > 3')&&home.includes('Retiradas pendentes · {retiradasAgendaM147.length}')&&home.includes('Ver mais {retiradasAgendaM147.length - 3} na Agenda')&&home.includes('router.push("/saude/retiradas?return_to=%2F")'),'3 retiradas visiveis, contagem real e acesso as demais');
const quantityP7=read('components/home/HomeDoseQuantityFollowUp.tsx');
ok(home.includes('!quantityAlreadyInBrain && quantityFollowUpInsight') &&
   home.includes('<HomeDoseQuantityFollowUp') &&
   quantityP7.includes('hasToggledDetails ? expanded : !checked') &&
   quantityP7.includes('insight.gravidadeSeguranca === "critica"') &&
   quantityP7.includes('Plano de segurança e apoio'),
   'Acompanhamento P7 acessivel, aberto antes da conferência e sem duplicar Brain');
ok(home.includes('renderAlert={alert => <AlertRow alert={{...alert, href: withReturnTarget(alert.href, "/")}} />}'),'alerta real renderiza pela autoridade anterior');
ok(home.includes('suppressOperationalOverlap('),'Brain mantém supressão canônica anterior');
ok(gate.split('"scripts/test-vault-m147-p1.cjs"').length===2,'suite P1 registrada uma única vez');
ok(gate.includes('"scripts/test-vault-m147-p0.cjs"')&&gate.includes('"scripts/test-vault-m146-premium-ux.cjs"'),'gates P0/M146 preservados');
// P4 R3: check real behavior rather than the obsolete source expression.
// This keeps M147 alias/id safety and confirms the new display authority.
const attentionFile='lib/home/home-attention-authority-p4-r3.ts';
const attentionCode=read(attentionFile);
const attentionAst=ts.createSourceFile(attentionFile,attentionCode,ts.ScriptTarget.Latest,true,ts.ScriptKind.TS);
ok(attentionAst.parseDiagnostics.length===0,'seletor da Home tem sintaxe TypeScript valida');
const attentionModule=new Module('p4r3home',module);
attentionModule._compile(ts.transpileModule(attentionCode,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,'p4r3home');
const selectHomeAttentionP4R3=attentionModule.exports.selectHomeAttentionP4R3;
ok(typeof selectHomeAttentionP4R3==='function','Home mantem seletor semantico puro');
const sameEvent={id:'sus-retirada-with1',kind:'sus',level:'atencao',href:'/saude/retiradas/detalhes?id=with1',title:'Retirada de medicamento',subtitle:'Compromisso agendado'};
const exactAlias=x.mergeExactWithdrawalAliasesM147([{id:'with1'}],[sameEvent]);
ok(exactAlias.aliasIds.has(sameEvent.id),'indice da retirada identifica mesmo evento por ID');
const topCard={href:'/hoje',title:'Resumo do dia',description:'Agenda da pessoa'};
ok(selectHomeAttentionP4R3([sameEvent],topCard,exactAlias.aliasIds).length===0,'retirada nao critica ja exibida na agenda nao duplica');
ok(selectHomeAttentionP4R3([{...sameEvent,level:'urgente'}],topCard,exactAlias.aliasIds).length===1,'retirada urgente continua no trilho');
ok(selectHomeAttentionP4R3([{...sameEvent,level:'vencido'}],topCard,exactAlias.aliasIds).length===1,'retirada vencida continua no trilho');
ok(selectHomeAttentionP4R3([{...sameEvent,href:'/saude/retiradas/detalhes?id=with2'}],topCard,exactAlias.aliasIds).length===1,'retirada diferente nao herda alias alheio');
ok(selectHomeAttentionP4R3([{...sameEvent,kind:'estoque'}],topCard,exactAlias.aliasIds).length===1,'estoque nao se mistura com retirada');
ok(!home.includes('safeReturnTarget(alert.href, "") !== safeReturnTarget(resumoContextual.href, "")'),'mesma URL nao oculta questoes distintas');

console.log('M147 P1: '+n+' contratos de tempo, equivalência real, preservação clínica e UI aprovados.');
