const fs=require('node:fs'),cp=require('node:child_process'),assert=require('node:assert/strict');
const core='1052156b454cd9d5e1c628d8fa830aa83afcb97e',ph='68153fd11fabfd3b842c4019563fe9c578ced3bc',p='lib/user-operation-feedback.ts';
const read=(ref,p)=>cp.execFileSync('git',['show',ref+':'+p],{encoding:'utf8'});
let feedback=read(core,p),phFeedback=read(ph,p);
const phRule=phFeedback.match(/  if \(message === "M02_R5_DEVICE_REVIEW_REQUIRED"\)\n    return [^\n]+;\n/);
assert(phRule,'Missing approved PharmaLens device-review rule');
const anchor='  if (/MACRO02_CUTOVER_NON_JSON|M02_CUTOVER_STORAGE_JSONB_WRITE/.test(message))';
assert(feedback.includes(anchor));feedback=feedback.replace(anchor,phRule[0]+anchor);
// One explicitly authored validation is safe. Do not restore generic exception passthrough.
const fallback='  if (error instanceof Error && clinicalValidationCopy.has(message)) return message + draft;';
assert(feedback.includes(fallback));feedback=feedback.replace(fallback,fallback+'\n  if (message === "Nome obrigatório") return fallback + " — Nome obrigatório" + draft;');
// Correct shadowed identifier: use the actual operation fallback parameter.
fs.writeFileSync(p,feedback);
const edit=fs.readFileSync('app/saude/medicamentos/editar/page.tsx','utf8'),detail=fs.readFileSync('app/saude/medicamentos/detalhes/page.tsx','utf8');
for(const marker of ['catalogEditScopeRef','loadedCatalogScope','selectionCurrent()','applyMode="explicit"','estoqueUnidade.trim() || null','item.estoque_unidade_medida ?? ""'])assert(edit.includes(marker),marker);
for(const marker of ['scopedMedication.user_id === user?.id','scopedMedication.person_id === activePersonId','doseUnit={estoqueInfo?.doseUnidade ?? null}'])assert(detail.includes(marker),marker);
assert(feedback.includes('technicalMessage')&&feedback.includes('authenticationFeedback')&&feedback.includes('safeOperationDiagnostic')&&feedback.includes('M02_R5_DEVICE_REVIEW_REQUIRED'));
const providers=fs.readFileSync('components/Providers.tsx','utf8');assert(providers.includes('normalizeIa20Route(usePathname())')&&providers.includes('confirmedOwnerLookup')&&providers.includes('ownedPersonResult?.pullOwner === profileOwner'));const pull=fs.readFileSync('lib/sync/pull.ts','utf8');assert(pull.includes('remoteTable === "persons" && (!Array.isArray(data)'));console.log('CORE_PHARMALENS_CONTRACTS_PRESERVED');
