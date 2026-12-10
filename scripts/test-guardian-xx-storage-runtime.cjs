'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const {test}=require('node:test');
require('fake-indexeddb/auto');
const Dexie=require('dexie').default;
const id=n=>'10000000-0000-4000-8000-'+String(n).padStart(12,'0');
const uid=id(1),pid=id(2),other=id(3),assetId=id(4);
const stamp='2026-11-20T00:00:00.000Z';
const fixtureFile=new File(['%PDF-1.4 synthetic fixture A'],'fixture.pdf',{type:'application/pdf'});
const secondFile=new File(['%PDF-1.4 synthetic fixture B'],'fixture.pdf',{type:'application/pdf'});
const sha=async blob=>Buffer.from(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())).toString('hex');
async function fixture(){
 const db=new Dexie('xx-m3-'+crypto.randomUUID());
 db.version(1).stores({persons:'id,user_id',clinical_assets:'id,person_id',syncQueue:'id++,table'});
 const files=new Map(),objects=new Map();
 let owner=uid,remoteOwner=uid,native=false,uploadHook=null,downloadHook=null,uploadCalls=0,downloadCalls=0;
 const bucket={
  async upload(key,blob,options){
   uploadCalls++;assert.equal(options.upsert,false);
   if(uploadHook)return uploadHook(key,blob);
   if(objects.has(key))return {error:{statusCode:'409'}};
   objects.set(key,blob);return {error:null,data:{path:key}};
  },
  async download(key){downloadCalls++;if(downloadHook)return downloadHook(key);return {data:objects.get(key)||null,error:objects.has(key)?null:{statusCode:'404'}};}
 };
 const supabase={auth:{getUser:async()=>({data:{user:remoteOwner?{id:remoteOwner}:null},error:null})},
  storage:{from:name=>{assert.equal(name,'clinical-private');return bucket;}}};
 const Filesystem={
  async writeFile({path,data}){files.set(path,data);},
  async readFile({path}){if(!files.has(path))throw Error('missing');return {data:files.get(path)};},
  async getUri({path}){return {uri:'file:///synthetic/'+path};},
  async rmdir(){files.clear();}
 };
 const mods=new Map();
 function load(file){
  file=path.resolve(file);
  if(file.endsWith('.mjs'))return require(file);
  if(mods.has(file))return mods.get(file).exports;
  const m=new Module(file,module);mods.set(file,m);m.filename=file;m.paths=Module._nodeModulePaths(path.dirname(file));
  m.require=name=>{
   if(name==='@/lib/db')return {db};
   if(name==='@/lib/supabase/local-auth')return {getLocalFirstAuthUser:async()=>({data:{user:owner?{id:owner}:null},error:null})};
   if(name==='@/lib/supabase/client')return {supabase};
   if(name==='@/lib/sync/enfileirarOperacao')return {enfileirarOperacao:async(table,op,payload)=>db.syncQueue.add({table,op,payload}),solicitarProcessamentoSync:()=>{}};
   if(name==='@/lib/native-runtime')return {isVaultNative:()=>native};
   if(name==='@capacitor/filesystem')return {Filesystem,Directory:{Data:'DATA'}};
   if(name.startsWith('@/')||name.startsWith('.')){
    const base=name.startsWith('@/')?path.resolve(name.slice(2)):path.resolve(path.dirname(file),name);
    const resolved=[base+'.ts',base+'.mjs',base].find(x=>fs.existsSync(x)&&fs.statSync(x).isFile());
    if(!resolved)throw Error('Unknown dependency '+name);return load(resolved);
   }
   return require(name);
  };
  m._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{fileName:file,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,file);
  return m.exports;
 }
 const repo=load('lib/clinical-exams-m3/repository.ts'),cache=load('lib/clinical-exams-m3/cache.ts');
 const row={id:assetId,user_id:uid,person_id:pid,sha256:await sha(fixtureFile),filename:'fixture.pdf',mime_type:fixtureFile.type,size_bytes:fixtureFile.size,storage_bucket:'clinical-private',storage_path:uid+'/'+pid+'/'+assetId+'.pdf',upload_status:'local_only',uploaded_at:null,created_at:stamp,updated_at:stamp,deleted_at:null,synced:false};
 await db.persons.add({id:pid,user_id:uid});await db.clinical_assets.add(row);
 return {db,repo,cache,row,files,objects,setOwner:v=>{owner=v;remoteOwner=v;},setNative:v=>{native=v;},setUpload:v=>{uploadHook=v;},setDownload:v=>{downloadHook=v;},counts:()=>({uploadCalls,downloadCalls}),readRow:()=>db.clinical_assets.get(assetId),close:()=>db.delete()};
}
test('real M3 repository: canonical upload ACK and exact retry use one object',async()=>{
 const x=await fixture();try{
  assert.equal(await x.repo.retryClinicalAssetM3(pid,assetId,fixtureFile),true);
  assert.equal((await x.readRow()).upload_status,'synced');
  assert.equal(await x.repo.retryClinicalAssetM3(pid,assetId,fixtureFile),true);
  assert.deepEqual(x.counts(),{uploadCalls:1,downloadCalls:0});
  assert.equal(x.objects.size,1);
 }finally{await x.close();}
});
test('lost ACK reconciles the original private bytes without overwrite',async()=>{
 const x=await fixture();try{
  x.setUpload(async(key,blob)=>{x.objects.set(key,blob);return {error:{statusCode:'503'}};});
  await assert.rejects(x.repo.retryClinicalAssetM3(pid,assetId,fixtureFile),/não confirmado/);
  assert.equal((await x.readRow()).upload_status,'failed');
  x.setUpload(null);
  assert.equal(await x.repo.retryClinicalAssetM3(pid,assetId,fixtureFile),true);
  assert.equal(x.objects.size,1);assert.equal(x.counts().downloadCalls,1);
 }finally{await x.close();}
});
test('unrelated success response and changed metadata cannot become synced',async()=>{
 const x=await fixture();try{
  x.setUpload(async()=>({error:null,data:{path:'other-object'}}));
  await assert.rejects(x.repo.retryClinicalAssetM3(pid,assetId,fixtureFile),/divergente/);
  assert.equal((await x.readRow()).upload_status,'failed');
  const newSha=await sha(secondFile);
  x.setUpload(async(key)=>{await x.db.clinical_assets.update(assetId,{sha256:newSha,upload_status:'local_only',updated_at:'2026-11-21T00:00:00Z'});return {error:null,data:{path:key}};});
  await assert.rejects(x.repo.retryClinicalAssetM3(pid,assetId,fixtureFile),/mudou/);
  assert.equal((await x.readRow()).sha256,newSha);assert.equal((await x.readRow()).upload_status,'local_only');
 }finally{await x.close();}
});
test('account change during upload or private download preserves scope and blocks ACK/disclosure',async()=>{
 const x=await fixture();try{
  x.setUpload(async(key,blob)=>{x.objects.set(key,blob);x.setOwner(other);return {error:null,data:{path:key}};});
  await assert.rejects(x.repo.retryClinicalAssetM3(pid,assetId,fixtureFile),/Sessão/);
  assert.notEqual((await x.readRow()).upload_status,'synced');
  x.setOwner(uid);x.setUpload(null);
  assert.equal(await x.repo.retryClinicalAssetM3(pid,assetId,fixtureFile),true);
  x.setDownload(async()=>{x.setOwner(other);return {data:fixtureFile,error:null};});
  await assert.rejects(x.repo.openClinicalAssetBlobM3(pid,assetId),/Sessão/);
 }finally{await x.close();}
});
test('native cache isolates digests, preserves historical bytes and shares only verified locators',async()=>{
 const x=await fixture();try{
  x.setNative(true);
  const old=x.cache.clinicalCachePathM3(uid,pid,assetId,fixtureFile.type);
  x.files.set(old,Buffer.from(await fixtureFile.arrayBuffer()).toString('base64'));
  const hashA=x.row.sha256,hashB=await sha(secondFile);
  await x.cache.writeClinicalCacheM3(uid,pid,assetId,secondFile.type,secondFile,hashB);
  assert.notEqual(x.cache.clinicalCachePathM3(uid,pid,assetId,fixtureFile.type,hashA),x.cache.clinicalCachePathM3(uid,pid,assetId,fixtureFile.type,hashB));
  assert.equal(await sha(await x.cache.readClinicalCacheM3(uid,pid,assetId,fixtureFile.type,hashA,fixtureFile.size)),hashA);
  assert.equal(await sha(await x.cache.readClinicalCacheM3(uid,pid,assetId,fixtureFile.type,hashB,secondFile.size)),hashB);
  assert.equal(await x.cache.cachedClinicalUriM3(uid,pid,assetId,fixtureFile.type,hashA,fixtureFile.size),'file:///synthetic/'+old);
  await assert.rejects(x.cache.writeClinicalCacheM3(uid,pid,assetId,fixtureFile.type,secondFile,hashA),/identidade/);
  assert.equal(x.files.size,2);
  assert.equal(await x.cache.readClinicalCacheM3(other,pid,assetId,fixtureFile.type,hashA,fixtureFile.size),null);
 }finally{await x.close();}
});
test('provider choice is explicit and never falls through to a different provider',()=>{
 const {selectStorageProvider,clinicalBucketProvider}=require('../lib/storage/provider.mjs');
 const supabase={},r2={};
 assert.equal(selectStorageProvider({supabase,r2},'r2'),r2);
 assert.equal(selectStorageProvider({supabase,r2},clinicalBucketProvider('clinical-private')),supabase);
 assert.throws(()=>selectStorageProvider({supabase},'r2'),/unavailable/);
 assert.throws(()=>selectStorageProvider({supabase},'constructor'),/unavailable/);
 assert.throws(()=>clinicalBucketProvider('vault-attachments'),/unavailable/);
});
