'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),ts=require('typescript');
const root=path.resolve(__dirname,'..'),cache=new Map();
function load(file){if(cache.has(file))return cache.get(file);const m={exports:{}};cache.set(file,m.exports);const out=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;new Function('module','exports','require',out)(m,m.exports,id=>id.startsWith('.')?load(path.resolve(path.dirname(file),id+'.ts')):require(id));return m.exports;}
const n=load(path.join(root,'lib/vital/navigation.ts'));
const q=h=>new URL(h,'https://vault.local').searchParams;
const home='/hoje?focus=doses#routine',training='/saude/vital/treinos',settings='/saude/vital?view=settings',nutrition='/saude/vital/nutricao';
const tab=n.vitalTabTarget(training,home);assert.equal(q(tab).get('return_to'),home);assert.equal(q(tab).get('vital_origin'),home);
const gear=n.vitalSubflowTarget(settings,training,home);const parent=q(gear).get('return_to');assert.equal(q(parent).get('vital_origin'),home);assert.equal(q(parent).get('return_to'),null);assert.equal(n.vitalExternalOrigin(q(gear).get('vital_origin'),parent),home);
assert.equal(n.vitalBackTarget(n.withVitalOrigin(settings,home),parent,home),tab);
const child=n.vitalSubflowTarget('/saude/fenix#fontes',settings,home);assert.equal(q(q(child).get('return_to')).get('vital_origin'),home);
assert.equal(q(n.vitalTabTarget(nutrition,home)).get('return_to'),home);
assert.equal(n.vitalExternalOrigin('https://bad.invalid',training),n.VITAL_FALLBACK);
assert.equal(n.vitalExternalOrigin('/saude/vital/planos',training),n.VITAL_FALLBACK);
assert.equal(n.vitalExternalOrigin('//bad.invalid',home),home);
assert.equal(n.vitalBackTarget(n.withVitalOrigin(training,home),n.withVitalOrigin(training,home),home),home);
assert.equal(n.vitalExternalOrigin(null,parent),home);
console.log('ONE_VAULT_NAVIGATION_PASS: origins, tabs, subflow, settings return, unsafe targets, self-return');
