import pathlib,sys,re
p=pathlib.Path(sys.argv[1]); f=p/'browser.cjs';s=f.read_text()
def replace(a,b):
 global s
 assert s.count(a)==1,a
 s=s.replace(a,b)
replace("const selectRows=(t)=>", """let catalogReady=false;
const catId='00000000-0000-4000-8000-000000000901',catVersion='00000000-0000-4000-8000-000000000902',catSub='00000000-0000-4000-8000-000000000903',ingredient='SUBSTANCIA SINTETICA QA';
const catRows={
 medication_products:[{id:catId,product_name:'QA Dose Sintetica',manufacturer:'Laboratório QA (fixture)',registration_number:null,active:true,source_version_id:catVersion}],
 medication_product_substances:[{product_id:catId,substance_id:catSub,source_version_id:catVersion,position:1,is_primary:true}],
 medication_substances:[{id:catSub,canonical_name:ingredient,active:true,source_version_id:catVersion}],
 medication_presentations:[{product_id:catId,presentation_label:'100 MG COMPRIMIDO',concentration_value:100,concentration_unit:'mg',pharmaceutical_form:'comprimido',package_description:null,active:true}],
 medication_catalog_versions:[{id:catVersion,source_key:'anvisa_synthetic_lab',source_name:'QA FONTE SINTETICA — não representa catálogo oficial',source_url:null,version:'fixture-1',published_at:'2026-01-01',imported_at:'2026-01-01T00:00:00Z',active:true}],
 medication_aliases:[],medication_regulatory_rules:[],medication_regulatory_rule_exceptions:[],medication_product_identity_memberships:[]
};
const selectRows=(t)=>Object.hasOwn(catRows,t)?(catalogReady?catRows[t]:[]):""")
replace("switch(name){","""switch(name){
    case 'search_medication_catalog':{const match=catalogReady&&/qa dose sintetica/i.test(String(b.p_query));return response(res,200,match?[{reference_id:catId,reference_type:'product',matched_text:'QA Dose Sintetica',score:1}]:[]);}""")
replace("if((req.headers.accept||'').includes('vnd.pgrst.object'))return rows.length===1?response(res,200,rows[0],h):bad(res,406,'No single fixture row');","""if((req.headers.accept||'').includes('vnd.pgrst.object'))return rows.length===1?response(res,200,rows[0],h):Object.hasOwn(catRows,t)&&rows.length===0?response(res,406,{code:'PGRST116',message:'JSON object requested, multiple (or no) rows returned',details:'The result contains 0 rows',hint:null}):bad(res,406,'No single fixture row');""")
# Observe native IndexedDB without injecting the bootstrap bundle (which imports
# a second Supabase client and can emit a cross-client SIGNED_IN while Save is in flight).
replace("const attach=async()=>", """const catalogLocal=()=>page.evaluate(()=>new Promise((resolve,reject)=>{
 const request=indexedDB.open('vault-db');
 request.onupgradeneeded=()=>{request.transaction.abort();reject(Error('Expected existing app DB'));};
 request.onerror=()=>reject(request.error);
 request.onsuccess=()=>{
  const db=request.result;
  try{
   const tx=db.transaction(['medicamentos','syncQueue'],'readonly');
   const meds=tx.objectStore('medicamentos').getAll(),queue=tx.objectStore('syncQueue').getAll();
   tx.oncomplete=()=>{db.close();resolve({meds:meds.result,queue:queue.result});};
   tx.onabort=tx.onerror=()=>{db.close();reject(tx.error||Error('Read-only IDB failed'));};
  }catch(e){db.close();reject(e);}
 };
}));
const attach=async()=>""")
# Historical test setup remains real: active device verification + physical stock count.
replace("await page.getByText('Aparelho conferido com a base remota.',{exact:false}).waitFor({timeout:120000});","await page.getByRole('heading',{name:'Conferência do aparelho Premium',exact:true}).waitFor({state:'hidden',timeout:120000});")
anchor="const center=()=>page.getByRole('region',{name:'Central de Doses'});"
replace(anchor,anchor+"\nconst requireCenter=async(options)=>{const end=Date.now()+options.timeout;while(Date.now()<end){if(await center().isVisible())return;const rail=page.getByRole('button',{name:'Ir para doses',exact:true});if(await rail.isVisible())await rail.click();try{await center().waitFor({state:'visible',timeout:2500});return;}catch(e){if(e.name!=='TimeoutError')throw e;}}await center().waitFor({state:'visible',timeout:1000});};")
s=re.sub(r"await center\(\)\.waitFor\((\{timeout:[0-9]+\})\)",r"await requireCenter(\1)",s)
end=s.index("console.log('UI_PHYSICAL_COUNT_REAL_PG_PASS');")+len("console.log('UI_PHYSICAL_COUNT_REAL_PG_PASS');")
tail=s.index("})().catch(async e=>")
assert end<tail
s=s[:end]+"""
 const before=localMed(await catalogLocal(),mid), remoteBefore=med(snapshot(),mid);
 assert.equal(before.formato,'partido');assert.equal(before.estoque_quantidade,10);assert.equal(before.estoque_unidade_medida,'comprimido');assert(before.estoque_ciclo_id);
 assert.equal(before.catalog_snapshot??null,null);assert.equal(remoteBefore.catalog_snapshot??null,null);
 const label=m=>({present:Object.hasOwn(m,'laboratorio_etiqueta'),value:m.laboratorio_etiqueta});
 const stock=m=>({quantity:m.estoque_quantidade,unit:m.estoque_unidade_medida,perDose:m.estoque_unidade_por_dose,cycle:m.estoque_ciclo_id,reference:m.estoque_data_referencia});
 catalogReady=true;
 const observe=r=>{const p=new URL(r.url()).pathname;if(p==='/auth/v1/user'||p.startsWith('/rest/v1/rpc/vault_macro02_'))console.log('CATALOG_HTTP',r.status(),p);};
 const observeFailed=r=>{const p=new URL(r.url()).pathname;if(p==='/auth/v1/user'||p.startsWith('/rest/v1/rpc/vault_macro02_'))console.log('CATALOG_HTTP_FAILED',p,r.failure()?.errorText);};
 page.on('response',observe);page.on('requestfailed',observeFailed);
 await navigate('/saude/medicamentos/editar?id='+mid+'&intent=basico');
 const input=page.getByPlaceholder('Nome comercial ou princípio ativo',{exact:true});await input.waitFor({timeout:60000});assert.equal(await input.inputValue(),'QA Dose Sintetica');
 const option=page.getByRole('button',{name:'Usar referência QA Dose Sintetica',exact:true});await option.waitFor({timeout:30000});await screenshot('catalog-before');
 await option.click();
 await page.getByText(/SUBSTANCIA SINTETICA QA/i).first().waitFor({timeout:30000});await screenshot('catalog-selected');
 const save=page.getByRole('button',{name:'Salvar Alterações',exact:true});await save.waitFor({timeout:30000});assert.equal(await save.isEnabled(),true,'selection alone must mark changed');
 await save.click();
 const valid=m=>m?.catalog_snapshot?.selection==='user_confirmed'&&m.catalog_snapshot.reference.id===catId&&m.catalog_snapshot.reference.activeIngredients?.includes(ingredient);
 await wait(async()=>valid(localMed(await catalogLocal(),mid)),'Editor selection local readback');
 const saved=localMed(await catalogLocal(),mid);assert.deepEqual(label(saved),label(before));assert.equal(saved.formato,'partido');assert.deepEqual(stock(saved),stock(before));assert.equal(saved.dosagem,before.dosagem);
 await wait(()=>valid(med(snapshot(),mid)),'Canonical metadata PG acknowledgement');
 const remote=med(snapshot(),mid);assert.equal(remote.formato,'partido');assert.deepEqual(stock(remote),stock(remoteBefore));assert.equal(remote.dosagem,remoteBefore.dosagem);assert.deepEqual(remote.catalog_snapshot,saved.catalog_snapshot);
 await wait(async()=>!(await catalogLocal()).queue.some(x=>x.payload?.macro02_metadata||x.payload?.macro02_compound||x.payload?.macro02_atomic),'Catalog queue acknowledgement');
 assert(calls.some(c=>c.name==='vault_macro02_commit_metadata_r5'&&JSON.stringify(c.b).includes(catId)),'must use real canonical metadata RPC');
 console.log('B2253_CATALOG_UI_SAVE_PG17_PASS');
 catalogReady=false;
 await navigate('/saude/medicamentos/editar?id='+mid+'&intent=basico');await page.getByText(/SUBSTANCIA SINTETICA QA/i).first().waitFor({timeout:30000});await screenshot('catalog-reloaded-official-offline');assert(valid(localMed(await catalogLocal(),mid)));
 await navigate('/saude/medicamentos');await page.getByText('QA Dose Sintetica',{exact:false}).first().waitFor({timeout:30000});await page.getByText(/Princípio ativo: SUBSTANCIA SINTETICA QA/i).first().waitFor({state:'attached',timeout:30000});assert.equal(await page.getByRole('button',{name:'Conferir identidade divergente de QA Dose Sintetica',exact:true}).count(),0);await screenshot('catalog-list-persisted');
 await ctx.close();ctx=await open();page=ctx.pages()[0]||await ctx.newPage();track(page);
 await navigate('/saude/medicamentos/editar?id='+mid+'&intent=basico');await page.getByText(/SUBSTANCIA SINTETICA QA/i).first().waitFor({timeout:30000});
 const cold=localMed(await catalogLocal(),mid);assert.deepEqual(label(cold),label(before));assert(valid(cold));assert.equal(cold.formato,'partido');assert.deepEqual(stock(cold),stock(before));assert(valid(med(snapshot(),mid)));assert.deepEqual(stock(med(snapshot(),mid)),stock(remoteBefore));await screenshot('catalog-cold-restart');
 console.log('B2253_CATALOG_RELOAD_IDENTITY_STOCK_PASS');
""" +s[tail:]
f.write_text(s)
f=p/'run.sh';s=f.read_text();anchor='UI_SEED_SQL\npsql_lab < "$p/migration-03-r6-candidate.sql"'
assert s.count(anchor)==1
s=s.replace(anchor,"""UPDATE public.medicamentos SET dosagem='100 mg',formato='partido',cores=ARRAY['#FFFFFF'],tipo_aquisicao='comprado' WHERE id='00000000-0000-4000-8000-000000000104';
"""+anchor)
f.write_text(s)
