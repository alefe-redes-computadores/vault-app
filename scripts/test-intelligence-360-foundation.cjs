const assert = require("node:assert/strict");
const fs = require("node:fs");
const ts = require("typescript");
const { createElement } = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const Module = require("node:module");
const resolve = Module._resolveFilename;
const oldTs = Module._extensions[".ts"];
const oldTsx = Module._extensions[".tsx"];
const path = require("node:path");
const root = path.resolve(__dirname, "..");
Module._resolveFilename = function (request, ...args) {
  return resolve.call(this, request.startsWith("@/") ? path.join(root, request.slice(2)) : request, ...args);
};
const compile = (mod, filename) => mod._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  fileName: filename,
  compilerOptions: {module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022},
}).outputText, filename);
Module._extensions[".ts"] = compile;
Module._extensions[".tsx"] = compile;

try {
  const { brainAnalysisAgeDays, projectBrainEvidenceContext } = require("../lib/health-intelligence/brain-evidence-context");
  const { brainV5JourneyKey } = require("../lib/health-intelligence/brain-v5");
  const { BrainV5DetailSheet } = require("../components/vault-intelligence/BrainV5DetailSheet");
  const asOf = "2026-11-30T14:00:00Z";
  assert.equal(brainAnalysisAgeDays("2026-11-29T11:00:00-03:00", asOf), 1);
  for (const invalid of ["2026-11-30", "2026-02-30T12:00:00Z", "2026-11-30T15:00:00Z", "bad"]) {
    assert.equal(brainAnalysisAgeDays(invalid, asOf), null);
  }

  const local = {user_id:"qa-owner", person_id:"qa-person"};
  const scope = {userId:local.user_id, personId:local.person_id};
  const context = {
    ...scope,
    medicamentos:[{...local,id:"m-1",nome:"QA Identidade"},
      {...local,id:"m-2",nome:"QA Identidade"}, {...local,id:"dupe",nome:"Ambígua"},
      {...local,id:"dupe",nome:"Também ambígua"}, {...local,id:"foreign",user_id:"other",nome:"Conta alheia"},
      {...local,id:"foreign-person",person_id:"other",nome:"Pessoa alheia"}],
    tratamentos:[{...local,id:"m-1",nome:"QA Tratamento"}], consultas:[], exames:[], cirurgias:[],
    registrosSaude:[], retiradas:[],
  };
  const snapshot = {
    kind:"alert", categoria:"estoque", titulo:"QA observação", mensagem:"Exemplo sintético",
    amostra:1, confianca:"media", urgencia:"media", evidencias:["QA fonte"], fontes_internas:[], fontes_externas:[],
    periodo_dias:7, entidade_tipo:"medicamento", entidade_id:"m-1",
    entidade_ids:["foreign","foreign-person","dupe"],
    relacoes_contextuais:[{tipo:"medicamento",id:"m-1"},{tipo:"tratamento",id:"m-1"},{tipo:"__proto__",id:"m-2"}],
  };
  const alert = {key:"qa-alert", person_id:local.person_id, state:"active", lane:"now", occurrences:1,
    first_detected_at:"2026-10-18T00:00:00Z", last_detected_at:"2026-10-20T00:00:00Z", snapshot};
  const original = JSON.stringify(alert);
  const evidenceContext = projectBrainEvidenceContext(alert, scope, context, asOf);
  assert.deepEqual(evidenceContext.relations.map(r=>[r.kind,r.id,r.label]),[
    ["medicamento","m-1","QA Identidade"],["tratamento","m-1","QA Tratamento"],
  ]);
  assert(evidenceContext.analysisAgeDays>30);
  assert.equal(evidenceContext.windowDays,7);
  assert.equal(projectBrainEvidenceContext(alert, {...scope,userId:"another"},context,asOf),null);
  assert.equal(projectBrainEvidenceContext({...alert,person_id:"another"},scope,context,asOf),null);
  assert.equal(projectBrainEvidenceContext({...alert,snapshot:{...snapshot,kind:"data_quality",periodo_dias:-1}},scope,context,asOf).limitations,"insufficient");
  assert.equal(JSON.stringify(alert),original);
  assert.notEqual(brainV5JourneyKey(alert),brainV5JourneyKey({...alert,snapshot:{...snapshot,entidade_ids:[]}}));
  assert.equal(brainV5JourneyKey(alert),brainV5JourneyKey({...alert,snapshot:{...snapshot,entidade_ids:[...snapshot.entidade_ids].reverse()}}));
  const relatedOnly = tipo => ({...alert,snapshot:{relacoes_contextuais:[{tipo,id:"m-1"}]}});
  assert.notEqual(brainV5JourneyKey(relatedOnly("tratamento")),brainV5JourneyKey(relatedOnly("medicamento")));

  const html = renderToStaticMarkup(createElement(BrainV5DetailSheet, {
    alert, evidenceContext, familyLabel:"QA", stateLabel:"Ativo",
    onClose() {}, onContext() {}, onFeedback() {}, onSnooze() {}, onToggleResolved() {},
  }));
  assert.match(html,/Contexto e atualidade da análise/);
  assert.match(html,/há mais de 30 dias/);
  assert.match(html,/QA Tratamento/);
  assert.doesNotMatch(html,/Conta alheia|Pessoa alheia|Ambígua/);
  console.log("Intelligence 360 Foundation: temporal, identity, typed grouping, negative scope and rendered dossier PASS");
} finally {
  Module._resolveFilename = resolve;
  if (oldTs) Module._extensions[".ts"] = oldTs; else delete Module._extensions[".ts"];
  if (oldTsx) Module._extensions[".tsx"] = oldTsx; else delete Module._extensions[".tsx"];
}
