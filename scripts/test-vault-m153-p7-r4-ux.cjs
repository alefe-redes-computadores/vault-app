'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const ts=require('typescript');
const read=p=>fs.readFileSync(p,'utf8');
const files=[
 'app/hoje/page.tsx','app/mais/page.tsx','app/perfil/page.tsx',
 'app/saude/medicamentos/page.tsx','app/ajuda/page.tsx','app/pessoas/editar/page.tsx',
 'components/hoje/TodayDateNavigation.tsx','components/hoje/TodayRoutinePulse.tsx',
 'components/hoje/TodayAgendaOverview.tsx','components/hoje/TodayRemindersPanel.tsx',
 'components/updates/VaultUpdateDisclosureR4.tsx','components/saude/MedicationActionsSheetR4.tsx'
];
for(const file of files){
 const content=read(file);
 const tree=ts.createSourceFile(file,content,ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX);
 assert.equal(tree.parseDiagnostics.length,0,'TSX parse '+file+': '+tree.parseDiagnostics.map(d=>d.messageText).join(';'));
}
const page=read('app/hoje/page.tsx'),cal=read('components/hoje/TodayDateNavigation.tsx');
const pulse=read('components/hoje/TodayRoutinePulse.tsx'),agenda=read('components/hoje/TodayAgendaOverview.tsx');
const more=read('app/mais/page.tsx'),profile=read('app/perfil/page.tsx');
const med=read('app/saude/medicamentos/page.tsx'),actions=read('components/saude/MedicationActionsSheetR4.tsx');
const help=read('app/ajuda/page.tsx'),update=read('components/updates/VaultUpdateDisclosureR4.tsx');
const person=read('app/pessoas/editar/page.tsx');
assert(!cal.includes('type="date"')&&cal.includes('aria-haspopup="dialog"')&&cal.includes('role="dialog"'),'custom date sheet no native picker');
assert(cal.includes('Semana da data selecionada')&&cal.includes('Voltar para Hoje')&&cal.includes('onSelectDate(value)'),'week strip and direct day selection');
assert(!page.includes('data-vault-p5p5-dose-shortcut="true"')&&page.includes('SUA ROTINA')&&page.includes('<TodayDateNavigation'),'Today header minimal');
assert(pulse.includes('Entender o progresso')&&pulse.includes('Este total é da linha do tempo selecionada'),'progress explanation behind info');
assert(/previewRows\s*=\s*overview.rows.filter\(\s*\(item\)\s*=>\s*item.kind\s*!==\s*"appointment"\s*\)/.test(agenda)&&page.includes('<TodayAppointmentCard'),'no duplicated appointment card identity');
assert(page.includes('TodayActionCenter')&&page.includes('TodayAgendaOverview'),'Brain operational context kept');
assert(page.includes('SmilePlus')&&page.includes('Registrar sintoma'),'check-in semantics');
assert(page.includes('vault:today:r4-return')&&/saved.person\s*!==\s*activePersonId/.test(page),'same owner/date scroll only');
assert(more.includes('<VaultUpdateCenter />')&&!more.includes('<VaultUpdateDisclosureR4')&&!more.includes('id="vault-updates-r4"'),'EC07-R2: direct canonical center, no redundant disclosure');
assert(read('components/updates/VaultUpdateCenter.tsx').includes('id="vault-updates"')&&read('components/updates/VaultUpdateCenter.tsx').includes('VaultUpdateHistory'),'update destination and history preserved');
// Preserve the original no-made-up-version requirement as a behavioral gate.
// The old literal accepted the Web JS fallback as native identity.
const Module=require('node:module');
function isolated(file,deps={}){
 const m=new Module(file,module);m.require=id=>{assert(Object.hasOwn(deps,id),'unexpected dependency '+id);return deps[id]};
 m._compile(ts.transpileModule(read(file),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,file);return m.exports;
}
const experience=isolated('lib/updates/release-experience-xix.ts');
let nativeState;
const jsx=(type,props)=>({type,props});
const walk=(n,out=[])=>{if(Array.isArray(n))n.forEach(v=>walk(v,out));else if(n&&typeof n==='object'){out.push(n);walk(n.props?.children,out)}return out};
const words=n=>Array.isArray(n)?n.map(words).join(' '):typeof n==='string'||typeof n==='number'?String(n):n&&typeof n==='object'?words(n.props?.children):'';
const disclosure=isolated('components/updates/VaultUpdateDisclosureR4.tsx',{
 react:{useSyncExternalStore:()=>nativeState},'react/jsx-runtime':{jsx,jsxs:jsx},
 'lucide-react':new Proxy({},{get:(_,name)=>name}),
 '@/lib/updates/client':{getVaultUpdateServerSnapshot(){},getVaultUpdateSnapshot(){},subscribeVaultUpdates(){}},
 '@/lib/app-version':{APP_VERSION:'1.4.0'},'@/lib/updates/release-experience-xix':experience
}).VaultUpdateDisclosureR4;
const same={phase:'ready',runtime:'android',decision:'current',installedBuild:2412,release:{build:2412,version:'1.4.0'}};
for(const version of ['',undefined,'1.3.9']){
 nativeState={...same,installedVersion:version};const view=disclosure();
 assert(!words(view).includes('Última versão distribuída instalada')&&!walk(view).some(n=>n.type==='CheckCircle2'),'no made-up APK version or green status');
 if(!version){assert(words(view).includes('Versão não identificada'));assert(!words(view).includes('v1.4.0'),'Web fallback must not masquerade as Android');}
}
nativeState={...same,installedVersion:'1.4.0'};assert(words(disclosure()).includes('Última versão distribuída instalada')&&walk(disclosure()).some(n=>n.type==='CheckCircle2'),'exact observed identity is current');
nativeState={...nativeState,installedBuild:2413};assert(!walk(disclosure()).some(n=>n.type==='CheckCircle2'),'ahead is not current');
nativeState={...same,runtime:'web',installedVersion:''};assert(words(disclosure()).includes('v1.4.0')&&!walk(disclosure()).some(n=>n.type==='CheckCircle2'),'Web fallback remains separate');
assert(more.includes('grid grid-cols-1 gap-2 min-[380px]:grid-cols-2 [&_button]:min-w-0')&&more.includes('grid grid-cols-1 gap-2 border-t border-surface-border/35 pb-3 pt-3'),'data grid');
assert(more.includes('return_to=%2Fmais')&&profile.includes('Voltar para Mais')&&person.includes('fromMoreR4 ? "/mais" : "/pessoas"'),'canonical return Mais');
assert(help.includes('topicGroupsR4')&&help.includes('searchHelpTopics(query)'),'help semantic groups and search');
assert(med.includes('grid-cols-[minmax(0,1fr)_88px]')&&med.includes('showChevron={false}'),'fixed 88px action slot only when actionable');
const medLucideImports=med.match(/import\s*\{([^}]+)\}\s*from\s*["']lucide-react["']/);
assert(medLucideImports&&/\bChevronRight\b/.test(medLucideImports[1]),'ChevronRight used in 78px action column must be imported');
assert(med.includes('secondaryActionSheetR4')&&med.includes('aria-label="Ações do medicamento"')&&actions.includes('window.setTimeout(onClose,0)'),'secondary actions run before closing sheet');
assert(med.includes('actionLayoutM150P3.primary')&&med.includes('MedicationRestockAction')&&med.includes('setQuickDoseMedId'),'original clinical action handlers unchanged');
assert(med.includes('compactCareActionLabelR4')&&med.includes('Abrir retirada')&&med.includes('Registrar aquisição')&&med.includes('aria-label={`${careAction.description} para ${med.nome}`}'),'short visible CTA never discards full clinical meaning');
assert(read('components/hoje/TodayRemindersPanel.tsx').includes('<a href="/saude/lembretes"')&&read('components/hoje/TodayRemindersPanel.tsx').includes('lembrete(s) programado(s)'),'reminder link preserves independent row buttons and full count');
for (const today of [page,read('components/hoje/DormantHojePage.tsx')]) {
  const areas=['doses','agenda','cuidado','diario','brain'].map(id=>today.indexOf(`id="hoje-${id}"`));
  assert(areas.every((position,index)=>position>=0&&(index===0||position>areas[index-1])),
    'Today follows the approved area order in Premium and Legacy');
  assert(today.indexOf('<TodayActionCenter')>areas[4], 'Brain remains reachable through its dedicated area');
}
const gate=read('scripts/test-v63-release-gate.mjs');
assert.equal(gate.split('"scripts/test-vault-m153-p7-r4-ux.cjs"').length-1,1,'registered once in V63');
console.log('VAULT M153 P7 R4: semântica, navegação e 12 ASTs OK');
