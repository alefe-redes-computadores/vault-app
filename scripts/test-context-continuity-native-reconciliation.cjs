const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript");
function load(file,deps={}){
 const mod={exports:{}};
 new Function("exports","module","require",ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(mod.exports,mod,id=>{if(id in deps)return deps[id];throw Error(id)});
 return mod.exports;
}
const pending=new Map([[123,{id:123,extra:{type:"document_expiry",docId:"d"}}],[456,{id:456,extra:{type:"medication_renewal",medicamentoId:"m"}}],[789,{id:789,extra:{type:"dose_reminder"}}]]);
let scheduled=0,cancelled=0,permission="granted",native=true,enabled=true;
const LocalNotifications={getPending:async()=>({notifications:[...pending.values()]}),checkPermissions:async()=>({display:permission}),schedule:async({notifications})=>{for(const n of notifications){scheduled++;pending.set(n.id,n)}},cancel:async({notifications})=>{for(const n of notifications){cancelled++;pending.delete(n.id)}}};
const platform={"@capacitor/local-notifications":{LocalNotifications}};
const reconciler=load("lib/notification-reconciliation.ts",platform);
const policies=load("lib/m3/policy-record-p2.ts");
const {reconcileHealthEventNotifications:reconcile}=load("lib/health-reminders/event-scheduler.ts",{...platform,
 "@/lib/notification-preferences":{isVaultNotificationCategoryEnabled:()=>true},
 "@/lib/m3/notification-overrides":{getEventOffsetsM3:({fallback})=>fallback},
 "@/lib/m3/policy-record-p2":policies,
 "@/lib/notification-brain":{formatReminderOffset:n=>String(n),getVaultNotificationBrainSettings:()=>({dateOnlyEventTime:"09:00",plannedPurchaseTime:"09:00",eventOffsets:{consulta:[1440]}})},
 "@/lib/native-runtime":{isVaultNative:()=>native},
 "@/lib/notifications":{ensureVaultNotificationChannel:async()=>{},isNotificationPreferenceEnabled:()=>enabled,VAULT_NOTIFICATION_CHANNEL_ID:"vault_reminders"},
 "@/lib/notification-reconciliation":reconciler});
const day=new Date();day.setDate(day.getDate()+20);const civil=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
const event={id:"d",userId:"u",personId:"p",kind:"receita",title:"Sensitive medication",date:civil(day),status:"agendada",targetRoute:"/saude/documentos/detalhes?id=d",defaultOffsets:[21600,1440,0]};
const policy={user_id:"u",person_id:"p",event_kind:"receita",event_id:"d",enabled:true,offsets:[1440],custom_at:null};
(async()=>{
 assert.equal(await reconcile([event],[],["d"],["m"]),3);
 assert.equal(pending.has(123),false);assert.equal(pending.has(456),false);assert.equal(pending.has(789),true);
 const alarms=[...pending.values()].filter(n=>n.extra?.vaultHealthEvent);
 assert.equal(alarms.length,3);
 assert(alarms.every(n=>n.title==="Lembrete do Vault"&&!n.body.includes("Sensitive")&&n.extra.userId==="u"&&n.extra.personId==="p"&&n.extra.eventId==="d"&&!JSON.stringify(n.extra).includes("Sensitive")));
 const oldSchedule=scheduled,oldCancel=cancelled;
 await reconcile([event],[],["d"],["m"]);assert.equal(scheduled,oldSchedule);assert.equal(cancelled,oldCancel);
 assert.equal(await reconcile([event],[policy],["d"],["m"]),1);
 const firstOwnerIds=[...pending.values()].filter(n=>n.extra?.vaultHealthEvent).map(n=>n.id);
 assert.equal(await reconcile([{...event,userId:"other",personId:"other-person"}],[policy],["d"],[]),3);
 assert(firstOwnerIds.every(id=>!pending.has(id)));
 assert([...pending.values()].filter(n=>n.extra?.vaultHealthEvent).every(n=>n.extra.userId==="other"&&n.extra.personId==="other-person"));
 assert.equal(await reconcile([event],[policy],["d"],["m"]),1);
 assert.equal(await reconcile([{...event,date:civil(new Date(day.valueOf()+86400000))}],[policy],["d"],["m"]),1);
 assert.equal([...pending.values()].filter(n=>n.extra?.vaultHealthEvent).length,1);
 assert.equal(await reconcile([event],[{...policy,enabled:false}],["d"],["m"]),0);
 assert.equal(pending.size,1);
 await reconcile([event],[],["d"],["m"]);permission="denied";assert.equal(await reconcile([event],[],["d"],["m"]),0);assert.equal(pending.size,1);
 permission="granted";native=false;assert.equal(await reconcile([event],[],["d"],["m"]),0);assert.equal(pending.size,1);
 native=true;enabled=false;assert.equal(await reconcile([event],[],["d"],["m"]),0);
 enabled=true;await reconcile([event],[],["d"],["m"]);assert.equal(await reconcile([],[],["d"],["m"]),0);assert.equal(pending.size,1);
 console.log("CONTEXT_RX_NATIVE_ADAPTER_PASS: real scheduler/reconciliation against synthetic Capacitor API; not OS delivery");
})().catch(e=>{console.error(e);process.exitCode=1;});
