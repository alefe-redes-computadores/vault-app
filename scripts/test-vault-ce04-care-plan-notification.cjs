// CE04 directed runtime contract. Uses the installed TypeScript compiler; no clinical data.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const vm = require("node:vm");
const source = fs.readFileSync("lib/health-intelligence/care-plan-notification.ts","utf8");
const moduleObject = { exports: {} };
const storage = new Map();
vm.runInNewContext(ts.transpileModule(source, {compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText, {
  exports: moduleObject.exports, window:{localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}}
});
const api = moduleObject.exports;
const item = {id:"action:test:withdrawal",phenomenon:"withdrawal",occurrenceKey:"synthetic-1",lane:"now",evidenceKind:"recorded",confidence:"moderate",priorityScore:96,dueDate:"2026-12-05",supplyRoute:"Origem A",href:"/saude/retiradas/detalhes?id=synthetic-1"};
const plan = {ownerKey:"synthetic-account:synthetic-person",decision:item};
const decide = (next,previous) => api.decideCarePlanNotification({...plan,decision:next},previous);
assert.equal(decide(item,null).reason,"eligible_first");
const previous = api.recordCarePlanNotification(plan,item,1000);
assert.equal(decide({...item,priorityScore:100,confidence:"high"},previous).reason,"unchanged");
assert.equal(decide({...item,priorityScore:95},previous).deliver,false);
assert.equal(decide({...item,supplyRoute:"Rótulo atualizado"},previous).deliver,false);
assert.equal(decide({...item,dueDate:"2026-12-06"},previous).reason,"changed");
assert.equal(decide({...item,id:"action:test:other"},previous).deliver,true);
assert.equal(decide({...item,occurrenceKey:"synthetic-2"},previous).deliver,true);
assert.equal(decide({...item,evidenceKind:"projected"},previous).reason,"ineligible");
assert.equal(decide({...item,lane:"prepare"},previous).deliver,false);
assert.equal(decide({...item,confidence:"limited"},previous).deliver,false);
assert.equal(decide(null,previous).reason,"ineligible");
const legacy={...previous,semanticSignature:undefined,activeOccurrences:[],signature:[item.id,item.lane,item.evidenceKind,item.priorityScore,item.dueDate,item.supplyRoute].join(":")};
assert.equal(decide({...item,priorityScore:99,supplyRoute:"Nova etiqueta"},legacy).deliver,false);
assert.equal(decide({...item,dueDate:"2026-12-04"},legacy).deliver,true);
assert.equal(api.readCarePlanNotificationMemory("another-account:synthetic-person"),null);
assert.equal(api.clearCarePlanNotificationMemory(plan.ownerKey).notificationId,previous.notificationId);
assert.equal(api.readCarePlanNotificationMemory(plan.ownerKey),null);
// Preserve the V70 timestamp for safe rollback, without interpreting it as delivered.
assert.equal(previous.scheduledFor,1000);
const legacyTimestamp={...previous};delete legacyTimestamp.scheduledFor;
assert.equal(api.parseCarePlanNotificationMemory(legacyTimestamp).scheduledFor,1000);

function loadPolicy(path) {
  const exports={};
  vm.runInNewContext(ts.transpileModule(fs.readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{
    exports,require:()=>({}),window:{localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)}}
  });
  return exports;
}
const copy=loadPolicy("lib/health-intelligence/notification-policy.ts");
assert.equal(copy.getPrivacySafeBrainNotificationCopy("health_insight").title,"VAULT Brain");
assert.equal(copy.getPrivacySafeBrainNotificationCopy("care_plan").title,"Continuidade do cuidado");
assert(!JSON.stringify(copy.getPrivacySafeBrainNotificationCopy("health_insight")).includes("medicamento"));
const presentation = {};
const presentationStorage = new Map();
vm.runInNewContext(ts.transpileModule(fs.readFileSync("lib/notification-preferences.ts","utf8"), {
  compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020},
}).outputText, {
  exports:presentation, CustomEvent:class {},
  window:{localStorage:{setItem:(key,value)=>presentationStorage.set(key,value),getItem:key=>presentationStorage.get(key)},dispatchEvent(){}},
});
assert.equal(presentation.getVaultBrainNotificationPresentation("owner","person"),"discreet");
presentation.setVaultBrainNotificationPresentation("owner","person","contextual");
assert.equal(presentation.getVaultBrainNotificationPresentation("owner","person"),"contextual");
assert.equal(presentation.getVaultBrainNotificationPresentation("owner","other"),"discreet");
assert.equal(presentation.getVaultBrainNotificationPresentation("other","person"),"discreet");
presentation.setVaultBrainNotificationPresentation("owner","person","discreet");
assert.equal(presentation.getVaultBrainNotificationPresentation("owner","person"),"discreet");
presentation.setVaultBrainNotificationPresentation("owner","person","detailed");
assert.equal(presentation.getVaultBrainNotificationPresentation("owner","person"),"detailed");
assert.match(copy.getProtectedBrainNotificationCopy({id:"arbitrary-sos-signal",categoria:"uso_sos",titulo:"QA",comparacao:{janelaAnterior:"Anterior",janelaAtual:"Atual",valorAnterior:7,valorAtual:18}}).body,/7 → 18 tomadas/);
assert.match(copy.getProtectedBrainNotificationCopy({id:"new-structure",categoria:"sintomas",titulo:"QA",mensagem:"Mudança documentada de registros."}).body,/Mudança documentada de registros/);
const tokenRow={episode:1,occurrences:2,last_detected_at:"2026-12-06T00:00:00Z",material_fingerprint:"PRIVATE"};
const token=copy.brainNoticeRevision(tokenRow);assert(!token.includes("PRIVATE"));
assert(copy.isCurrentBrainNotice({brainRevision:token,targetRoute:"/context"},tokenRow,"/context"));
assert(!copy.isCurrentBrainNotice({brainRevision:token,targetRoute:"/context"},{...tokenRow,occurrences:3},"/context"));
assert(!copy.isCurrentBrainNotice({brainRevision:token,targetRoute:"/context"},tokenRow,"/other"));
assert(!copy.isCurrentBrainNotice({brainRevision:token,targetRoute:"/context"},undefined,"/context"));
assert(!copy.getProtectedBrainNotificationCopy({id:"other-test",titulo:"QA",comparacao:{valorAnterior:7,valorAtual:18}}).body.includes("7 → 18"));
const careCopy=copy.getDiscreetContextualNotificationCopy("care_plan");
const brainCopy=copy.getDiscreetContextualNotificationCopy("health_insight");
assert.notEqual(careCopy.body,brainCopy.body);
assert.equal(careCopy.title,"Lembrete do Vault");
assert.equal(brainCopy.title,"Lembrete do Vault");
assert.match(careCopy.body,/ação pendente/);
assert.match(brainCopy.body,/revisar/);
assert.ok(!JSON.stringify([careCopy,brainCopy]).includes(item.id));
const brain=loadPolicy("lib/health-intelligence/insight-memory.ts");
const insight={id:"synthetic-alert",categoria:"synthetic",kind:"alert",titulo:"Synthetic",gravidadeSeguranca:"importante",urgencia:"media",confianca:"alta",amostra:5};
brain.recordHealthInsightDelivery("synthetic-person",insight,5000);
const brainEntry=brain.readHealthInsightMemory("synthetic-person",insight);
assert.equal(brainEntry.lastScheduledFor,5000);
assert.equal(brainEntry.lastDeliveredAt,5000);
const brainKey=[...storage.keys()].find(k=>k.startsWith("vault_health_insight_memory_v61:"));
const legacyBrain={...brainEntry};delete legacyBrain.lastScheduledFor;storage.set(brainKey,JSON.stringify(legacyBrain));
assert.equal(brain.readHealthInsightMemory("synthetic-person",insight).lastScheduledFor,5000);
assert.equal(brain.shouldDeliverHealthInsight("synthetic-person",insight,5001).reason,"cooldown_active");
const reconciler=fs.readFileSync("components/InsightNotificationReconciler.tsx","utf8");
assert.ok(reconciler.indexOf("if (isLoading || !context || context.userId !== user.id || context.personId !== activePersonId) return;") < reconciler.indexOf("const plan = careCommand") && reconciler.includes("if (isLoading || !context || context.userId !== user.id || context.personId !== activePersonId) return;"));
assert.match(reconciler,/channel\.id===PROTECTED_CHANNEL && channel\.visibility===-1/);
assert.match(reconciler,/protectedMode \? getProtectedBrainNotificationCopy\(candidate\)/);
assert.match(reconciler,/n\.extra\?\.protectedCopy===true&&!protectedMode/);
assert.ok(reconciler.includes('getDiscreetContextualNotificationCopy("care_plan")')&&reconciler.includes('getDiscreetContextualNotificationCopy("health_insight")'));
console.log("CE02/CE04 runtime and integration contracts: 30 assertions passed");

const alternate={...item,id:"action:test:alternate",occurrenceKey:"synthetic-2",href:"/saude/retiradas/detalhes?id=synthetic-2"};
const fullPlan={...plan,items:[item,alternate]};
api.recordCarePlanNotification(fullPlan,item,10000);
let memory=api.pruneCarePlanNotificationMemory({...fullPlan,decision:alternate});
assert.equal(api.decideCarePlanNotification({...fullPlan,decision:alternate},memory).deliver,true);
api.recordCarePlanNotification({...fullPlan,decision:alternate},alternate,11000);
memory=api.pruneCarePlanNotificationMemory(fullPlan);
assert.equal(api.decideCarePlanNotification(fullPlan,memory).deliver,false);
assert.equal(api.decideCarePlanNotification({...fullPlan,decision:alternate},memory).deliver,false);
assert.equal(memory.activeOccurrences.length,2);
assert.equal(memory.signature,[alternate.id,alternate.lane,alternate.evidenceKind,alternate.priorityScore,alternate.dueDate,alternate.supplyRoute].join(":"));
assert.equal(memory.scheduledFor,memory.deliveredAt);
memory=api.pruneCarePlanNotificationMemory({...fullPlan,items:[alternate],decision:alternate});
assert.equal(memory.activeOccurrences.length,1);
assert.equal(api.decideCarePlanNotification(fullPlan,memory).deliver,true);
assert.equal(api.pruneCarePlanNotificationMemory({...fullPlan,items:[],decision:null}),null);
assert.equal(api.readCarePlanNotificationMemory(fullPlan.ownerKey),null);
console.log("CE04 alternating active occurrences: 10 additional checks passed");
