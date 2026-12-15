const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const read = (file) => fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");
// Load the actual dependency graph, including the new withdrawal coherence projection.
const root=path.resolve(__dirname,".."),cache=new Map();
function load(file){file=path.resolve(root,file);if(cache.has(file))return cache.get(file).exports;const m={exports:{}};cache.set(file,m);const code=ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function("exports","module","require",code)(m.exports,m,n=>n.startsWith("@/")?load(n.slice(2)+".ts"):n.startsWith(".")?load(path.resolve(path.dirname(file),n)+".ts"):require(n));return m.exports;}
const { withdrawalDueState, indexScheduledWithdrawals, medicationAccessAction } = load("lib/medication-access-action.ts");
const rows = [
  { id: "old", medicamento_id: "m1", status: "agendada", data: "2026-10-21" },
  { id: "done", medicamento_id: "m1", status: "realizada", data: "2026-10-19" },
  { id: "next", medicamento_id: "m1", status: "agendada", data: "2026-10-29" },
];
// Compare indexed result with the original exact per-row predicate, including
// another person, another cycle, another day, and duplicate identifiers.
const coherence=load("lib/careflow-m2/withdrawal-coherence.ts");
const p={id:"open",user_id:"u",person_id:"p",medicamento_id:"m",fornecimento_ciclo_id:"cycle",status:"agendada",data:"2026-10-21"};
const completed={...p,id:"closed",status:"realizada"};
const cases=[p,completed,{...p,id:"other-day",data:"2026-10-22"},{...p,id:"other-person",person_id:"q"},{...p,id:"other-cycle",fornecimento_ciclo_id:"another"},{...p,id:"unscoped",fornecimento_ciclo_id:null},{...p,id:"same-id"},{...completed,id:"same-id",data:"2026-10-20"}];
assert.deepEqual(coherence.withdrawalConflictsM2(cases),cases.map(r=>coherence.conflictingWithdrawalM2(r,cases)).filter(Boolean));
assert.deepEqual(coherence.availableWithdrawalsM2(cases),cases.filter(r=>r.status==="agendada"&&!r.realizada_em&&!r.renovacao_realizada_id&&!coherence.conflictingWithdrawalM2(r,cases)));
assert.deepEqual(coherence.availableWithdrawalsM2(cases).map(r=>r.id),["other-day","other-person","other-cycle","unscoped"]);
// A cancelled public appointment may supersede its legacy mirror only in the exact scope.
const publicMed={id:"m",user_id:"u",person_id:"p",tipo_aquisicao:"sus",data_retorno_sus:p.data};
const terminal={...p,tipo:"sus",status:"cancelada"};
const closed=coherence.indexClosedSUSMirrorDaysM2([terminal]);
assert.equal(coherence.projectSUSMirrorM2(publicMed,closed).data_retorno_sus,undefined);
assert.equal(publicMed.data_retorno_sus,p.data,"projection never mutates the stored medication");
for(const alternative of [{...publicMed,person_id:"q"},{...publicMed,user_id:"v"},{...publicMed,data_retorno_sus:"2026-10-22"}])assert.equal(coherence.projectSUSMirrorM2(alternative,closed),alternative);
const unresolved=coherence.indexClosedSUSMirrorDaysM2([terminal,{...p,id:"still-open",tipo:"sus"}]);
assert.equal(coherence.projectSUSMirrorM2(publicMed,unresolved),publicMed);
assert.equal(coherence.projectSUSMirrorM2(publicMed,coherence.indexClosedSUSMirrorDaysM2([{...terminal,tipo:"comprado"}])),publicMed);
const pending = indexScheduledWithdrawals(rows).get("m1");
assert.equal(pending.id, "old");
assert.equal(withdrawalDueState(pending, "2026-10-22"), "overdue");
assert.equal(withdrawalDueState(pending, "2026-10-21"), "today");
assert.equal(withdrawalDueState(pending, "2026-10-20"), "future");
assert.equal(withdrawalDueState(rows[1], "2026-10-22"), null);
assert.equal(withdrawalDueState({ ...pending, data: "21/10/2026" }, "2026-10-22"), null);
assert.match(medicationAccessAction({ deveRenovar: true, motivo: "sus" }, "m1", "/", { scheduledWithdrawalId: pending.id }).href, /id=old/);
const notifications = read("components/MedicamentosNotifications.tsx");
assert.match(notifications, /withdrawalDueState\(pendingWithdrawal, today\)/);
assert.match(notifications, /useLocalDay\(\)/);
assert.match(notifications, /scheduledWithdrawals, today/);
assert.match(notifications, /Retirada atrasada/);
assert.match(notifications, /current\.tipo !== "withdrawal"/);
const brain = read("lib/health-intelligence/medication-care-opportunities.ts");
// V228: a condição legada foi substituída pela política contextual; a retirada em aberto
// continua prioritária e a ausência de necessidade não gera oportunidade operacional.
assert.match(brain, /const decision = decideMedicationAlerts\(/);
assert.match(brain, /const visibleStockSignal = hasStockSignal && decision\.showStock/);
assert.match(brain, /const visibleRenewalSignal = insight\.deveRenovar && decision\.showPrescription && !decision\.withdrawal/);
assert.match(brain, /!visibleRenewalSignal && !visibleStockSignal && !overdueWithdrawal && !dueWithdrawal/);
const policyBox={exports:load('lib/health-intelligence/medication-alert-policy.ts')};
const medication = {id:'m1',user_id:'account',person_id:'person',tipo_uso:'sos',estoque_quantidade:70,status:'ativo'};
const matchingWithdrawal = {id:'old',medicamento_id:'m1',user_id:'account',person_id:'person',status:'agendada',data:'2026-10-21'};
const policyDecision = policyBox.exports.decideMedicationAlerts({medication,withdrawals:[matchingWithdrawal],today:'2026-10-22'});
assert.equal(policyDecision.withdrawal?.id,'old','V218: retirada existente deve manter identificador');
assert.equal(policyDecision.withdrawalOverdue,true,'V218: retirada vencida segue operacionalmente pendente');
assert.equal(policyDecision.focus,'withdrawal','V218: retirada tem prioridade sobre avisos de rotina');
assert.equal(policyDecision.showStock,false,'V218: SOS com 70 unidades não cria alarme de estoque');
assert.equal(policyDecision.showPrescription,false,'V218: SOS com retirada não duplica receita');
for(const completion of [{realizada_em:"2026-10-21T12:00:00Z"},{renovacao_realizada_id:"receipt"}])assert.equal(policyBox.exports.decideMedicationAlerts({medication,withdrawals:[{...matchingWithdrawal,...completion}],today:"2026-10-22"}).withdrawal,null,"status legado não sobrepõe evidência explícita de conclusão");
assert.equal(policyBox.exports.decideMedicationAlerts({medication:{...medication,tipo_uso:'continuo',estoque_quantidade:0},withdrawals:[matchingWithdrawal],today:'2026-10-22'}).showStock,true,'V218: medicação contínua zerada permanece visível');
assert.equal(policyBox.exports.decideMedicationAlerts({medication,withdrawals:[{...matchingWithdrawal,user_id:'other'}],today:'2026-10-22'}).withdrawal,null,'V218: compromissos alheios não entram na decisão');
assert.match(brain, /motivo: "sus" as const/);
const avatar = read("components/saude/HealthAvatar3D.tsx");
assert.match(avatar, /phoneRim=mesh\([^\n]+\.119\)/);
assert.match(avatar, /screen=mesh\([^\n]+\.128\)/);
console.log("V218: retirada atrasada permanece acionável; Avatar mostra moldura e tela sem sobreposição");
