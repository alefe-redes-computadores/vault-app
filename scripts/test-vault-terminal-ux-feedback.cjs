const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
function load(file){const m={exports:{}};new Function('module','exports',ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);return m.exports;}
const {syncAttemptFeedback:f}=load('lib/sync/attempt-feedback.ts'),{formatRegulatoryVerificationDate:d}=load('lib/medication-catalog/verification-date.ts');
assert.match(f(new Error('Tempo limite de leitura da sincronização atingido.')),/pendente/);
assert.match(f('M02_R5_PREIMAGE_CAS'),/Não foi possível concluir/);
assert.doesNotMatch(f('PT409 https://private.invalid'),/PT409|private/);
assert.equal(d('2026-09-08T21:50:56.733231+00:00'),'08/09/2026');
assert.equal(d('2026-02-30'),'data não informada');
assert.equal(d('unknown'),'data não informada');
const more=fs.readFileSync('app/mais/page.tsx','utf8');
assert(more.includes('runManualVaultSync({')&&more.includes('coordinatePull: task => runVaultPullSingleFlight(user.id, task, true)'));
assert(more.includes('operation.phase === "synced"')&&more.includes('pullIssue: () => getPullFailureMessage()'));
assert(!more.includes('Sincronizado com sucesso! ('));
console.log('TERMINAL_UX_FEEDBACK_PASS');
