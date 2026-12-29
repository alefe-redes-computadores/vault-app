#!/usr/bin/env node
"use strict";
const fs=require("node:fs");
const read=file=>fs.readFileSync(file,"utf8");
const ok=(value,label)=>{if(!value)throw new Error(`V272: ${label}`);console.log("OK:",label)};

const avatar=read("components/saude/HealthAvatar3D.tsx");
ok(avatar.includes("expressionHighlightScale")&&avatar.includes("object.scale.copy(base).multiplyScalar"),"brilho ocular preserva escala microscópica");
ok(!avatar.includes("expressionHighlights){object.position.y=restY")&&!avatar.includes("object.scale.setScalar(value===\"reflective\"?.82:1)"),"bolha gigante do Avatar não pode regressar");

const nav=read("components/BottomNav.tsx");
const compose=read("lib/navigation/bottom-nav-compose.ts");
const ts=require("typescript");
const compiled=ts.transpileModule(compose,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const box={exports:{}};
new Function("module","exports","require",compiled)(box,box.exports,id=>{
  if(id==="lucide-react")return new Proxy({},{get:(_target,key)=>String(key)});
  throw Error("V272: dependência inesperada no catálogo FAB: "+id);
});
const supplyChoices=box.exports.getComposeOptions("/saude/fornecimento",new URLSearchParams());
ok(nav.includes('from "@/lib/navigation/bottom-nav-compose"')&&
   nav.includes('normalizeNavPathname(pathname),')&&
   compose.includes('normalizedPathname === "/saude/fornecimento"')&&
   supplyChoices.length===1&&supplyChoices[0].path==="/saude/fornecimento?action=novo",
   "Fornecimento usa criação contextual funcional da barra inferior");
ok(nav.includes('"/saude/fornecimento",'),"barra inferior permanece disponível no Fornecimento");

const supply=read("app/saude/fornecimento/page.tsx");
ok(!supply.includes('rightAction={<button')&&supply.includes('params.get("action") === "novo"'),"cabeçalho não duplica ação Novo");
ok(supply.includes("overflow-x-hidden")&&supply.includes("grid-cols-1 gap-2 sm:grid-cols-2"),"layout de Fornecimento é responsivo sem trilho cortado");
ok(supply.includes("Ajuda e catálogo SUS")&&!supply.includes("Como organizar o fornecimento</summary>"),"ajuda redundante foi consolidada");
ok(!supply.includes("[requestedProcessId, requestedCycleId, medId, params]"),"efeito de URL não depende da identidade instável de searchParams");

const pending=read("components/PendingDosesModal.tsx");
// Phase H: review paths are explicit, but a redundant second screen is not
// a prerequisite. Keep the factual safety contract across both paths.
const collective=read("components/hoje/PendingReviewPathsR3.tsx");
ok(pending.includes("Iniciar revisão")&&pending.includes("Confirme somente o que aconteceu.")&&pending.includes("Selecione pelo menos uma ocorrência para salvar")&&pending.includes("A seleção não registra nenhuma ocorrência.")&&pending.includes("Os registros só serão gravados ao salvar.")&&collective.includes("Informe apenas o que aconteceu."),"lote distingue seleção, revisão e gravação explícita");
ok(collective.includes("Revisar todas disponíveis")&&collective.includes("Selecionar registros específicos")&&collective.includes("disabled={locked||!complete||expanded!==null}")&&collective.includes("onClick={onReview}")&&collective.includes("reviewTimeChoiceReadyR3(choices[r.key],r.day,today)")&&collective.includes("valid?.ok&&!invalidTime"),"revisão coletiva exige seleção válida, horário informado e ação explícita de salvar");
ok(pending.includes("Salvar e revisar próximo medicamento")&&pending.includes("disabled={existeProcessamento||!chosen||missingTime}")&&pending.includes("resolveReviewTimeChoiceR3")&&read("components/hoje/PendingReviewPathsR3.tsx").includes("Horário real informado")&&!pending.includes("Confirmar como tomadas agora"),"ações finais de dose são inequívocas");

const boundary=read("app/error.tsx");
ok(boundary.includes("Tentar novamente")&&boundary.includes("window.location.reload()"),"falha transitória possui recuperação sem apagar dados");

console.log("\nVAULT V272 — AVATAR + FORNECIMENTO + DOSES + RESILIÊNCIA: OK");
