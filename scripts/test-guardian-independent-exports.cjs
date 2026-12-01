'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),ts=require('typescript'),{test}=require('node:test');
require('fake-indexeddb/auto');const Dexie=require('dexie').default;
const root=path.resolve(__dirname,'..');
const A={user_id:'10000000-0000-4000-8000-000000000001',person_id:'10000000-0000-4000-8000-000000000002'};
const A2={user_id:A.user_id,person_id:'10000000-0000-4000-8000-000000000003'};
const B={user_id:'10000000-0000-4000-8000-000000000004',person_id:'10000000-0000-4000-8000-000000000005'};
function loadWith(stubs){const cache=new Map();function load(name){const file=path.resolve(root,name);if(cache.has(file))return cache.get(file);const mod={exports:{}};cache.set(file,mod.exports);const text=fs.readFileSync(file,'utf8');const js=ts.transpileModule(text,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 new Function('require','module','exports',js)(name=>{if(Object.hasOwn(stubs,name))return stubs[name];if(name.startsWith('@/'))return load(name.slice(2)+'.ts');if(name.startsWith('.'))return load(path.resolve(path.dirname(file),name)+'.ts');return require(name);},mod,mod.exports);cache.set(file,mod.exports);return mod.exports;}return load;}


test('owner-scoped export excludes native binding, HC recovery state and foreign clinical rows', async () => {
  const db=new Dexie('guardian-export-'+crypto.randomUUID());
  const model=loadWith({})('lib/vital/model.ts');
  const names=[
    'persons','documents','medicamentos','renovacoes','retiradas','fornecimentos','fornecimento_ciclos',
    'fornecimento_itens','fornecimento_documentos','medicos','farmacias','hospitais','locais','exames','consultas',
    'cirurgias','tratamentos','cids','doseLogs','credentials','bankCards','vaults','instituicoes','anexos_clinicos',
    'settings','registros_saude','health_reminders','health_goals','health_profiles','health_devices','versiculos',
    'medicamento_tratamentos','exame_tratamentos','vaultMembers','syncQueue','a1_treatment_phases',
    'a1_prescription_links','a1_supply_locations','health_connect_connections','health_connect_imports',...model.TABLES,
  ];
  db.version(1).stores(Object.fromEntries(names.map(name=>[name,'id,user_id,person_id'])));
  const load=loadWith({'@/lib/db':{db}});
  try {
    await db.open();
    await db.persons.bulkAdd([A,A2,B].map(s=>({id:s.person_id,user_id:s.user_id})));
    await db.registros_saude.bulkAdd([
      {...A,id:'owner-row',nome:'QA_OWNER_RECORD'},
      {...B,id:'foreign-row',nome:'QA_FOREIGN_RECORD'},
    ]);
    await db.health_connect_connections.add({...A,id:'connection',note:'QA_REVOKED_SCOPE'});
    await db.health_connect_imports.add({...A,id:'intent',note:'QA_UNCERTAIN_ACK'});
    const {exportAllData}=load('lib/export.ts');
    const json=await exportAllData(A.user_id);
    assert.equal(JSON.parse(json).registros_saude.length,1);
    assert.match(json,/QA_OWNER_RECORD/);
    assert.doesNotMatch(json,/QA_FOREIGN_RECORD|QA_REVOKED_SCOPE|QA_UNCERTAIN_ACK|scopeToken|health_connect_connections|health_connect_imports/);
  } finally {await db.delete();}
});

test('Vital restore validator rejects resurrected HC permissions and foreign account scope',()=>{
  const {validateVitalBackup}=loadWith({})('lib/vital/backup.ts');
  const payload={schema:1,scope:A,created_at:new Date().toISOString(),entries:[]};
  assert.deepEqual(validateVitalBackup(payload,A).entries,[]);
  assert.throws(()=>validateVitalBackup(payload,B),/pessoa ativa/);
  for(const table of ['health_connect_connections','health_connect_imports']){
    assert.throws(()=>validateVitalBackup({...payload,entries:[{table,row:{...A,id:'native-restore',synced:false}}]},A),/Registro do backup inválido/);
  }
});
