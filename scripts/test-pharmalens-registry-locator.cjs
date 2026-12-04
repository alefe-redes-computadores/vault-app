'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict'),{test}=require('node:test'),ts=require('typescript');
const modules=new Map();let port;
function load(rel){
 if(rel==='lib/supabase/client.ts')return{supabase:{from:(...args)=>port.from(...args),rpc:(...args)=>port.rpc(...args)}};
 if(modules.has(rel))return modules.get(rel).exports;
 const x=ts.transpileModule(fs.readFileSync(rel,'utf8'),{fileName:rel,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},reportDiagnostics:true});
 a.equal(x.diagnostics.length,0);const m={exports:{}};modules.set(rel,m);
 new Function('module','exports','require',x.outputText)(m,m.exports,n=>load(n.startsWith('@/')?n.slice(2)+'.ts':path.posix.normalize(path.posix.join(path.posix.dirname(rel),n))+'.ts'));return m.exports;
}
const {SupabaseMedicationCatalogProvider:Provider}=load('lib/medication-catalog/supabase-provider.ts');
const registration='123456789',product={id:'synthetic-product',product_name:'Synthetic medicine',registration_number:registration,active:true};
function fixture(rows=[product]){
 const calls=[];let fault=false;
 port={from(table){a.equal(table,'medication_products');calls.push(['from',table]);let selected=rows;const q={select(cols){a.equal(cols,'id, product_name, registration_number, active');return q;},eq(key,value){calls.push([key,value]);selected=selected.filter(x=>x[key]===value);return q;},async maybeSingle(){if(fault||selected.length>1)return{data:null,error:{message:'synthetic read rejected'}};return{data:selected[0]??null,error:null};}};return q;},async rpc(name,args){calls.push(['rpc',name,args]);return{data:[],error:null};}};
 return{calls,fail(v){fault=v;}};
}
test('exact explicit registry lookup reuses active catalogue and preserves product ID and locator',async()=>{
 const f=fixture(),p=new Provider();
 const x=await p.searchLight(registration),y=await p.searchLight('1.2345.6789');
 a.deepEqual(x,y);a.equal(x.length,1);a.deepEqual(x[0],{referenceId:product.id,referenceType:'product',canonicalName:product.product_name,matchedText:product.product_name,score:1,registrationLocator:registration});
 a.deepEqual(f.calls,[['from','medication_products'],['registration_number',registration],['active',true]]);
});
test('unknown/inactive registry has no fuzzy fallback; presentation or barcode is not truncated',async()=>{
 const f=fixture([{...product,active:false}]),p=new Provider();
 for(const value of [registration,'123456788','1234567890001','12345678901234','1.2345.6789-001'])a.deepEqual(await p.searchLight(value),[]);
 a.equal(f.calls.filter(x=>x[0]==='from').length,2);a.equal(f.calls.filter(x=>x[0]==='rpc').length,0);
});
test('ambiguous or failed registry read fails closed and does not cache failure',async()=>{
 const f=fixture(),p=new Provider();f.fail(true);await a.rejects(p.searchLight(registration));f.fail(false);a.equal((await p.searchLight(registration)).length,1);
 const g=fixture([product,{...product,id:'other'}]);await a.rejects(new Provider().searchLight(registration));a.equal(g.calls.filter(x=>x[0]==='rpc').length,0);
});
test('text and ingredient search remains on canonical RPC; registry path is explicit only',async()=>{
 const f=fixture(),p=new Provider();await p.searchLight('Synthetic medicine');await p.searchLight('Synthetic ingredient');await p.search(registration);
 a.equal(f.calls.filter(x=>x[0]==='rpc').length,3);a.equal(f.calls.filter(x=>x[0]==='from').length,0);
});
test('hydration must retain registry and ID; mismatched product is not a result',async()=>{
 fixture();const p=new Provider();const q=(await p.searchLight(registration))[0];
 const ref={id:product.id,canonicalName:product.product_name,sources:[],regulatoryIdentity:{referenceType:'product',productId:product.id,registrationNumber:registration}};
 // Isolate the existing hydration port to assert the new guard, not a real database claim.
 p.getByTypedId=async()=>ref;a.equal((await p.hydrateQuickResult(q)).reference,ref);
 p.getByTypedId=async()=>({...ref,regulatoryIdentity:{...ref.regulatoryIdentity,registrationNumber:'123456788'}});a.equal(await p.hydrateQuickResult(q),null);
 p.getByTypedId=async()=>({...ref,regulatoryIdentity:{...ref.regulatoryIdentity,productId:'other'}});a.equal(await p.hydrateQuickResult(q),null);
 p.getByTypedId=async()=>({...ref,regulatoryIdentity:{referenceType:'substance'}});a.equal(await p.hydrateQuickResult(q),null);
});
