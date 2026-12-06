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
const item = {id:"action:test:withdrawal",phenomenon:"withdrawal",occurrenceKey:"synthetic-1",lane:"now",evidenceKind:"recorded",confidence:"moderate",priorityScore:96,dueDate:"2026-12-05",supplyRoute:"Origem A"};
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
const legacy={...previous,signature:[item.id,item.lane,item.evidenceKind,item.priorityScore,item.dueDate,item.supplyRoute].join(":")};
assert.equal(decide({...item,priorityScore:99,supplyRoute:"Nova etiqueta"},legacy).deliver,false);
assert.equal(decide({...item,dueDate:"2026-12-04"},legacy).deliver,true);
assert.equal(api.readCarePlanNotificationMemory("another-account:synthetic-person"),null);
assert.equal(api.clearCarePlanNotificationMemory(plan.ownerKey).notificationId,previous.notificationId);
assert.equal(api.readCarePlanNotificationMemory(plan.ownerKey),null);
console.log("CE04 runtime: 16 assertions passed");
