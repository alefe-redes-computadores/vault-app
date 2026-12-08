#!/usr/bin/env node
'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),read=rel=>fs.readFileSync(path.join(root,rel),'utf8');
const hook=read('hooks/useGeneralDocumentFormDossier.ts');
const createPage=read('app/documentos/novo/page.tsx');
const editPage=read('app/documentos/editar/page.tsx');

assert.equal((hook.match(/useLiveQuery\(/g)||[]).length,1,'general document form has one reactive dossier');
assert(hook.includes('await Promise.all(['),'persons, vaults and target document load concurrently');
assert(hook.includes('db.persons.where("user_id").equals(user.id)'),'persons are account-owned');
assert(hook.includes('db.vaults.where("user_id").equals(user.id)'),'vaults are account-owned');
assert(hook.includes('vault.person_id === activePersonId'),'vaults are active-person-owned');
assert(hook.includes('documentsRepository.getById(documentId, activePersonId)'),'target document uses repository person authority');
for(const page of [createPage,editPage]) {
  assert(page.includes('useGeneralDocumentFormDossier'),'page consumes shared authorized dossier');
  assert(!page.includes('usePersons()'),'legacy persons subscription removed');
  assert(!page.includes('useLiveQuery('),'page has no direct Dexie subscription');
  const output=ts.transpileModule(page,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
  assert.equal((output.diagnostics||[]).filter(x=>x.category===ts.DiagnosticCategory.Error).length,0,'page parses');
}
assert(!editPage.includes('useDocument('),'edit target subscription moved into dossier');
assert(editPage.includes('if (isDossierLoading)'),'loading remains distinct from not-found');
assert(createPage.includes('createDocument')&&editPage.includes('updateDocument'),'canonical document mutations remain');
const {operationFeedback}=(()=>{const m={exports:{}};new Function('module','exports',ts.transpileModule(read('lib/user-operation-feedback.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);return m.exports;})();
const feedback=operationFeedback(new Error('QA controlled local transaction failure QuotaExceededError: private-record'), 'Não foi possível atualizar o documento',true);
assert.match(feedback,/formulário continua preenchido/);
assert.doesNotMatch(feedback,/QuotaExceededError|private-record|QA controlled/);
assert(editPage.includes('operationFeedback(error, updateCommitted')&&editPage.includes('JSON.stringify(["document-update", user?.id ?? doc.user_id, doc.person_id, id])'),'safe owner/person/document scoped feedback');
assert.equal((editPage.match(/3000, undefined, undefined, feedbackScope/g)||[]).length,2,'both error and success use the same operation scope');
assert(editPage.indexOf('updateCommitted =\n          true;')<editPage.indexOf('3000, undefined, undefined, feedbackScope'),'replace previous error only after confirmed write on success path');
const {replaceOperationToast}=(()=>{const m={exports:{}};new Function('module','exports',ts.transpileModule(read('lib/ui/toast-lifecycle.ts'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m,m.exports);return m.exports;})();
const key=(u,p,d)=>JSON.stringify(['document-update',u,p,d]);
const initial=[{id:'old',operationKey:key('a','p','d')},{id:'otherDoc',operationKey:key('a','p','e')},{id:'otherPerson',operationKey:key('a','q','d')},{id:'otherOwner',operationKey:key('b','p','d')},{id:'independent'}];
const retry={id:'success',operationKey:key('a','p','d')};
assert.deepEqual(replaceOperationToast(initial,retry).map(t=>t.id),['otherDoc','otherPerson','otherOwner','independent','success']);
assert.equal(initial.length,5);assert.deepEqual(replaceOperationToast(initial,{id:'otherUnscoped'}).map(t=>t.id),['old','otherDoc','otherPerson','otherOwner','independent','otherUnscoped']);
assert.deepEqual(replaceOperationToast(replaceOperationToast(initial,retry),{id:'newError',operationKey:retry.operationKey}).map(t=>t.id),['otherDoc','otherPerson','otherOwner','independent','newError']);
const provider=read('components/ToastProvider.tsx');
assert(provider.includes('replaceOperationToast(current, newToast)')&&provider.includes('key={toast.operationKey ?? toast.id}'),'provider replaces in place, retaining independent errors and stable presentation identity');
assert(provider.includes('current?.operationKey === operationKey ? null : current'),'same-scope obsolete details retired');
console.log('VAULT V317 — one authorized dossier for general document create/edit forms OK');
