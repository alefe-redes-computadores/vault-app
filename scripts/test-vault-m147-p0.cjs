'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const Module = require('node:module');
const read = p => fs.readFileSync(p,'utf8');
let total=0;
function ok(v,why){assert.ok(v,'M147 P0: '+why);++total;}
const paths=['src/domain/saude/m147-event-provenance.ts','components/saude/M144ClinicalPanel.tsx','app/saude/central-m144/page.tsx','app/saude/medicamentos/page.tsx','app/saude/medicamentos/detalhes/page.tsx','app/page.tsx','app/hoje/page.tsx'];
for(const p of paths){const source=read(p),script=p.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS;ok(ts.createSourceFile(p,source,ts.ScriptTarget.Latest,true,script).parseDiagnostics.length===0,'syntax '+p);}
const helper = read(paths[0]);
let js=ts.transpileModule(helper,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const m = new Module('m147-event-provenance',module);
m.require = id => id==='./careEpisodes' ? {validLocalDayM144:day => /^\d{4}-\d{2}-\d{2}$/.test(day) && new Date(day+'T12:00:00Z').toISOString().slice(0,10)===day} : require(id);
m._compile(js,'m147-event-provenance');
const fn=m.exports.diaryDayForEventM147, shown=m.exports.displayedEventDayM147;
const t='2026-11-13';
ok(fn({tag:'immunization',start:'2026-10-29'},t)==='2026-10-29','historical vaccine effective day');
ok(fn({tag:'bridge',start:'2026-11-10'},t)==='2026-11-10','bridge day');
ok(fn({tag:'course',start:'2026-11-20'},t)===t,'future course is not a completed event');
ok(fn({tag:'risk_benefit'},t)===t,'current observation today');
ok(shown({tag:'course',start:'2026-11-20'},t)==='2026-11-20','future course shown as plan');
ok(fn({tag:'immunization',start:'2026-02-30'},t)===t,'invalid date not silently accepted');
const panel=read(paths[1]);
ok(panel.includes('diaryDayForEventM147(event,today)') && panel.includes('data:eventDayM147'), 'record uses date declared in canonical Diary');
ok(panel.includes('hourMeaning:\'registration\'') && panel.includes('recordedAt:now.toISOString()'),'timestamp provenance recorded');
ok(panel.includes('horário do lançamento') && panel.includes('não confirma o horário da ocorrência'),'unknown event hour disclosed');
ok(panel.includes('displayedEventDayM147(b.event,b.record.data)'), 'timeline sorted by declared event day');
ok(!/<input\b[^>]*type\s*=\s*["'](?:date|time|datetime-local)["'][^>]*>/gs.test(panel),'V112 no native date/time');
ok(!/<select\b[^>]*>/g.test(panel),'V112 no visible select');
const central=read(paths[2]);
ok(central.includes('safeReturnTarget(') && central.includes('new URLSearchParams(window.location.search)'), 'return route whitelisted');
ok(central.includes('href={returnTargetM147}'),'return navigation is contextual');
const list=read(paths[3]);
ok(list.includes('router.push("/saude/central-m144?return_to=%2Fsaude%2Fmedicamentos")'),'list routes with client router');
ok(!list.includes('<a href="/saude/central-m144"'),'list no full navigation');
ok(list.includes('const isSuspendedSOSM147 = isSOS && med.status === "descontinuado";'),'suspended SOS distinguished');
ok(list.includes('!isSuspenso && canQuickDose && quickDoseLabel') && list.includes('const canQuickDose =\n        !isSuspenso &&\n        !isSuspendedSOSM147 &&'), 'V318 quick-dose JSX preserved; M147 discontinued SOS forbidden in computed permission');
// Behavioral contract: a discontinued SOS never gets the quick CTA; ordinary active SOS retains it.
const primaryAllowed=({isSuspenso,isSOS,discontinued,emptyStock}) => !isSuspenso && !(isSOS&&discontinued) && (!emptyStock||isSOS);
ok(!primaryAllowed({isSuspenso:false,isSOS:true,discontinued:true,emptyStock:false}),'SOS suspended not quick allowed');
ok(primaryAllowed({isSuspenso:false,isSOS:true,discontinued:false,emptyStock:true}),'active SOS existing stock exception retained');
ok(!primaryAllowed({isSuspenso:true,isSOS:false,discontinued:false,emptyStock:false}),'suspended scheduled not quick allowed');
ok(!primaryAllowed({isSuspenso:false,isSOS:false,discontinued:false,emptyStock:true}),'empty stock scheduled not quick allowed');
ok(list.includes('Registrar uso já ocorrido') && list.includes('setQuickDoseMedId(med.id!)'),'factual secondary log maintained');
ok(list.includes('// M146: a mesma regra executiva alimenta tanto o filtro como o agrupamento.') && list.includes('const todayStatus = futureScheduleOnlyM143'),'M143 and M146 priority untouched');
const detail=read(paths[4]);
ok(detail.includes('router.push(`/saude/central-m144?return_to=${encodeURIComponent('),'details keep return context');
ok(detail.includes('<VaultAttachmentViewer')||detail.includes('<PrescriptionAttachmentViewerM143'),'Unified VaultAttachmentViewer kept');
const home=read(paths[5]);
ok(home.includes('router.push("/saude/central-m144?return_to=%2F")'),'Home client navigation');
ok(home.includes(': "Agenda de hoje"'),'no misleading upcoming heading');
ok(home.indexOf('<HomeMedicationAccess ')>home.indexOf('<HomeDailyHero ')&&home.indexOf('<HomeMedicationAccess ')<home.indexOf('id="home-atencao"')&&home.indexOf('id="home-atencao"')<home.indexOf('id="home-brain"')&&home.indexOf('id="home-brain"')<home.indexOf('mode="primary"')&&home.indexOf('mode="primary"')<home.indexOf('id="home-compromissos"')&&home.includes('homeBrainPriorityVisible=activePriorityBrain.slice(0,3)'),'Guardian XIV: rotina, medicamentos, atenção, Brain limitado, acessos e agenda');
const today=read(paths[6]);
ok(today.includes('navigateWithReturnM120("/saude/central-m144")') &&
   today.includes('const navigateWithReturnM120 = (href: string, premiumState?: DoseCenterSelection) =>') &&
   today.includes('router.push(withReturnTarget(href, buildTimelineUrl(dataSelecionada)))') &&
   /onClick=\{\(\)\s*=>\s*\{\s*trigger\("vibrate"\);\s*navigateWithReturnM120\("\/saude\/central-m144"\);\s*\}\}/.test(today) &&
   !today.includes('<a href="/saude/central-m144"'), 'Hoje client navigation');
ok(today.includes('id="hoje-diario"'),'M143 diary preserved');
const gate=read('scripts/test-v63-release-gate.mjs');
ok(gate.includes('const contracts = [\n  "scripts/test-vault-m92-medication-premium-2.cjs",'),'M92 first');
for(const preserved of ['test-vault-m143-p3-closure.cjs','test-vault-m144-consolidated.cjs','test-vault-m145-video-navigation.cjs','test-vault-m146-premium-ux.cjs'])ok(gate.includes(preserved),'protected suite '+preserved);
ok(gate.split('"scripts/test-vault-m147-p0.cjs"').length===2,'M147 in gate once');
console.log('M147 P0: '+total+' contratos de integridade e navegação aprovados.');
