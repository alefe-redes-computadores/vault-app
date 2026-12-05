'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript'),path=require('node:path'),cp=require('node:child_process');
const BASE='78905427fd36ae51f4d79e6614e0f12e4e9d5b0f';
function load(ref){
 const cache=new Map();
 const read=p=>ref?cp.execFileSync('git',['show',ref+':'+p],{encoding:'utf8'}):fs.readFileSync(p,'utf8');
 function mod(p){p=path.posix.normalize(p.endsWith('.ts')?p:p+'.ts');if(cache.has(p))return cache.get(p).exports;const m={exports:{}};cache.set(p,m);new Function('exports','module','require',ts.transpileModule(read(p),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(m.exports,m,id=>id.startsWith('@/')?mod(id.slice(2)):id.startsWith('.')?mod(path.posix.join(path.posix.dirname(p),id)):(()=>{throw Error('Unexpected dependency '+id)})());return m.exports}
 return {h:mod('lib/home/context-preferences'),viva:mod('lib/home/home-viva-p4'),ev:mod('lib/home/context-evidence'),restock:mod('lib/health-intelligence/medication-restock-navigation')};
}
const today='2026-12-05',uid='fixture-u1',pid='fixture-p1',stamp=today+'T12:00:00.000Z';
const map=new Map();global.window={localStorage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,String(v))},dispatchEvent:()=>true};global.localStorage=window.localStorage;
const context={userId:uid,personId:pid,renovacoes:[],retiradas:[],medicamentos:[],consultas:[]};
const checks=({h,viva,ev,restock})=>{
 const href=restock.medicationRestockHref('synthetic','/hoje?foco=doses');
 const acq={key:'synthetic',label:'Ver reposição',href:'/saude/renovacao/detalhes?id=synthetic',shortcut:'supply'};
 const alert={person_id:pid,state:'resolved',closure_reason:'user_marked',resolved_at:stamp,snapshot:{link:href}};
 return [
 ['VEX01a-original',()=>assert.equal(h.homeShortcutFromHref('/saude/renovacao/nova?medicamento_id=synthetic&mode=acquisition'),'supply')],
 ['VEX01b-original',()=>assert.deepEqual(h.selectHomeActions({mode:'hybrid',primary:'prescriptions',secondary:'routine'},{},today,acq).map(a=>a.key),['prescriptions','synthetic'])],
 ['A01-real-restock-producer',()=>assert.equal(h.homeShortcutFromHref(href),'supply')],
 ['A02-typed-stock-click',()=>{map.clear();const a=viva.homeOperationalShortcut({id:'stock-fixture',lane:'now',phenomenon:'stock',href:restock.medicationStockCountHref('synthetic','/hoje')},uid+':'+pid,uid,pid);assert.equal(a.shortcut,'supply');h.learnHomeNavigation(uid,pid,today,a.href,a.shortcut);assert.deepEqual(h.readHomeUse(uid,pid,today),{supply:{days:[today]}})}],
 ['A03-explicit-supply-over-ambiguous-detail',()=>{map.clear();h.learnHomeNavigation(uid,pid,today,acq.href,acq.shortcut);assert.deepEqual(h.readHomeUse(uid,pid,today),{supply:{days:[today]}})}],
 ['A04-generic-document-not-prescription',()=>assert.equal(h.homeShortcutFromHref('/saude/documentos/detalhes?id=synthetic'),null)],
 ['A05-untyped-mixed-renewal-detail',()=>assert.equal(h.homeShortcutFromHref('/saude/renovacao/detalhes?id=synthetic'),null)],
 ['A06-explicit-receipt-route',()=>assert.equal(h.homeShortcutFromHref('/saude/renovacao/nova?medicamento_id=synthetic&receipt_document_id=synthetic-doc&origin=comprado'),'supply')],
 ['A07-ledger-user-resolution-real-restock',()=>assert.deepEqual(ev.homeEvidenceFacts(context,[alert],uid,pid,today),[{shortcut:'supply',at:stamp}])],
 ['A08-ledger-auto-closure-not-use',()=>assert.deepEqual(ev.homeEvidenceFacts(context,[{...alert,closure_reason:'not_reported'}],uid,pid,today),[])],
 ['A09-facts-owner-scope-and-planning-date',()=>{const rows=[{user_id:uid,person_id:pid,id:'r1',medicamento_id:'synthetic',tipo_aquisicao:'comprado',data_aquisicao:'2026-12-10',created_at:stamp},{user_id:uid,person_id:'other',id:'r2',data:today,created_at:stamp}];assert.deepEqual(ev.homeEvidenceFacts({...context,renovacoes:rows},[{...alert,person_id:'other'}],uid,pid,today),[{shortcut:'supply',at:stamp}]);assert.deepEqual(ev.homeEvidenceFacts({...context,renovacoes:rows},[],uid,'other',today),[])}],
 ['A10-explicit-invalid-URL-must-not-learn',()=>{map.clear();h.learnHomeNavigation(uid,pid,today,'/saude/documentos/../renovacao','prescriptions');assert.deepEqual(h.readHomeUse(uid,pid,today),{})}]
 ];
};
function run(label,lib){const rows=[];for(const [id,fn] of checks(lib)){try{fn();rows.push({id,pass:true})}catch(e){rows.push({id,pass:false,error:e.message})}}console.log(label,JSON.stringify(rows));return rows}
const before=run('REFERENCE',load(BASE)),after=run('CURRENT',load(null));
assert.equal(before.find(x=>x.id==='VEX01a-original').pass,false);
assert.equal(before.find(x=>x.id==='VEX01b-original').pass,false);
if(after.some(x=>!x.pass))process.exitCode=1;
