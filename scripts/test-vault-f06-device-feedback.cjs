const a = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

const source = fs.readFileSync(path.join(__dirname, '../lib/user-operation-feedback.ts'), 'utf8');
const compiled = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS}}).outputText;
const mod = {exports: {}};
new Function('exports', 'module', compiled)(mod.exports, mod);
const {operationFeedback: f, safeOperationDiagnostic: d, presentErrorToast: t, isRemoteConfirmationPending: p} = mod.exports;
const code = 'M02_R5_DEVICE_REVIEW_REQUIRED';
const fallback = 'Erro ao cadastrar medicamento';
const message = f(new Error(code), fallback, true);
const checks = [
  ['operation', () => a.ok(message.startsWith(fallback))],
  ['blocked before write', () => a.match(message, /bloqueada antes de iniciar/)],
  ['reason', () => a.match(message, /autorização deste aparelho/)],
  ['draft preserved', () => a.match(message, /formulário continua preenchido/)],
  ['recovery', () => a.match(message, /conexão com a internet/)],
  ['explicit offline feedback contract', () => a.match(message.toLowerCase(), /sem conexão|offline|não foi possível|conexão|autoridade/)],
  ['no technical leak', () => a.ok(!message.includes(code))],
  ['toast idempotence', () => a.equal(t(message), message)],
  ['no false draft preservation', () => a.doesNotMatch(f(code, fallback), /formulário continua preenchido/)],
  ['diagnostic preserved', () => a.equal(d(code), code)],
  ['not remote uncertainty', () => a.equal(p(code), false)],
  ['uncertain ACK preserved', () => a.match(f('M02_COMPOUND_ACK', fallback, true), /confirmação do servidor está pendente/)],
  ['CAS preserved', () => a.match(f('PT409', fallback), /dados mudaram/)],
  ['session preserved', () => a.match(f('401', fallback), /sessão está ativa/)],
  ['cutover error preserved', () => a.match(f('MACRO02_CUTOVER_NON_JSON', fallback), /registro não foi concluído/)],
  ['unrelated error unchanged', () => a.equal(f('Nome obrigatório', fallback), fallback + ' — Nome obrigatório')]
];
for (const [name, run] of checks) {
  run();
  console.log('PASS', name);
}
console.log(checks.length + '/' + checks.length + ' passed');

// Exact authored stock-proof failure is useful; untrusted or altered text is not.
const historicalProofMessage="A movimentação desta tomada não está comprovada. Revise individualmente; nenhum débito foi criado.";
if(f(new Error(historicalProofMessage),"Não foi possível conferir a seleção")!==historicalProofMessage)throw Error("Missing factual historical rejection feedback");
if(f(new Error(historicalProofMessage+" PRIVATE_BACKEND_PAYLOAD"),"Não foi possível conferir a seleção").includes("PRIVATE_BACKEND_PAYLOAD"))throw Error("Untrusted detail leaked");
