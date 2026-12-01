import sys,pathlib,re
p=pathlib.Path(sys.argv[1]);src=p/'browser.cjs';s=src.read_text()
def replace(a,b):
 global s
 assert s.count(a)==1, a
 s=s.replace(a,b)
replace("await page.getByText('Aparelho conferido com a base remota.',{exact:false}).waitFor({timeout:120000});","await page.getByRole('heading',{name:'Conferência do aparelho Premium',exact:true}).waitFor({state:'hidden',timeout:120000});")
anchor="const center=()=>page.getByRole('region',{name:'Central de Doses'});"
replace(anchor,anchor+"\nconst requireCenter=async(options)=>{const end=Date.now()+options.timeout;while(Date.now()<end){if(await center().isVisible())return;const rail=page.getByRole('button',{name:'Ir para doses',exact:true});if(await rail.isVisible())await rail.click();try{await center().waitFor({state:'visible',timeout:2500});return;}catch(e){if(e.name!=='TimeoutError')throw e;}}await center().waitFor({state:'visible',timeout:1000});};")
s,n=re.subn(r"await center\(\)\.waitFor\((\{timeout:[0-9]+\})\)",r"await requireCenter(\1)",s)
assert n>=5
replace("await page.getByRole('heading',{name:'Registrar Dose',exact:true}).waitFor({timeout:60000});await page.getByRole('button',{name:'comprimido',exact:true}).click();await screenshot('03-dose-explicit-unit');await page.getByRole('button',{name:'Registrar tomada agora',exact:true}).click();await page.getByRole('button',{name:/^Tomei às 00:00/}).click();","""const review=page.getByRole('dialog',{name:'Confirmar dose',exact:true});await review.waitFor({timeout:60000});await review.getByLabel('Quantidade realmente administrada').fill('1');const units=review.getByRole('group',{name:'Opções de unidade administrada'});if(!await units.isVisible())await review.getByRole('group',{name:'Unidade administrada'}).getByRole('button',{expanded:false}).click();await units.getByRole('button',{name:'comprimido',exact:true}).click();await screenshot('03-dose-explicit-unit');await review.getByRole('button',{name:/Tomei no horário programado/}).click();""")
anchor="console.log('MACRO02_ACTIVE_PREMIUM_BROWSER_PG17_GATE_PASS');"
extra="""
await navigate('/hoje');await requireCenter({timeout:60000});await center().getByRole('button',{name:'Pendentes',exact:true}).click();
await center().getByRole('button',{name:'Conferir dose de QA Estoque Zero, 00:02',exact:true}).click();
await page.getByRole('button',{name:'Ignorar',exact:true}).click();
const notTaken=page.getByRole('dialog',{name:'Registrar não tomada',exact:true});await notTaken.waitFor({timeout:30000});
assert.equal(await notTaken.getByLabel('Quantidade realmente administrada').count(),0);await screenshot('07-p0-non-take');
await notTaken.getByRole('button',{name:'Não tomei por falta',exact:true}).click();
const zeroId='00000000-0000-4000-8000-000000000304';
await wait(async()=>{const x=await local();return x.doses.some(d=>d.medicamento_id===zeroId&&d.ignorado_em&&!d.tomado_em&&d.motivo==='sem_estoque')&&localMed(x,zeroId).estoque_quantidade===0},'Independent non-take without stock');
await wait(()=>snapshot().rows.doseLogs.some(d=>d.medicamento_id===zeroId&&d.ignorado_em&&!d.tomado_em&&d.motivo==='sem_estoque'),'Non-take remote receipt');assert.equal(med(snapshot(),zeroId).estoque_quantidade,0);
await navigate('/hoje');await requireCenter({timeout:60000});await center().getByRole('button',{name:'Pendentes',exact:true}).click();assert.equal(await center().getByRole('button',{name:'Conferir dose de QA Estoque Zero, 00:02',exact:true}).count(),0);console.log('B2253_P0_NO_TAKE_PASS');
await center().getByRole('button',{name:'Conferir dose de QA Dose Sintetica, 00:01',exact:true}).click();await page.getByRole('button',{name:'Tomar',exact:true}).click();const reused=page.getByRole('dialog',{name:'Confirmar dose',exact:true});await reused.waitFor({timeout:30000});assert.equal(await reused.getByLabel('Quantidade realmente administrada').count(),0);await screenshot('08-reused-confirmation');await reused.getByRole('button',{name:/Tomei conforme o planejado/}).click();await wait(async()=>{const x=await local();return x.doses.some(d=>d.medicamento_id===mid&&d.horario==='00:01'&&d.tomado_em&&d.unidade_dose==='tablet'&&d.quantidade===1)&&localMed(x,mid).estoque_quantidade===8},'Reused scoped preference');await wait(()=>med(snapshot(),mid).estoque_quantidade===8,'Reused remote receipt');console.log('B2253_UNIT_REUSE_PASS');
await navigate('/');await page.getByText('Início',{exact:true}).first().waitFor({timeout:60000});await screenshot('09-home');await navigate('/hoje');await requireCenter({timeout:60000});await screenshot('10-today');
"""
replace(anchor,anchor+extra)
src.write_text(s)
run=p/'run.sh';s=run.read_text()
anchor='UI_SEED_SQL\npsql_lab < "$p/migration-03-r6-candidate.sql"'
assert s.count(anchor)==1
s=s.replace(anchor,"""INSERT INTO public.medicamentos(id,user_id,person_id,nome,dosagem,tipo_uso,status,estoque_quantidade,estoque_unidade_medida,estoque_unidade_por_dose,estoque_horarios,estoque_data_referencia,tratamento_ids,cid_ids,forma_farmaceutica) VALUES('00000000-0000-4000-8000-000000000304','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','QA Estoque Zero','1 unidade','continuo','ativo',0,'comprimido',1,ARRAY['00:02'],current_date-1,ARRAY[]::text[],ARRAY[]::text[],'comprimido');
"""+anchor)
run.write_text(s)
