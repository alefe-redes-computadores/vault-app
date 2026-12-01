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
await navigate('/hoje');await requireCenter({timeout:60000});await center().getByRole('button',{name:'Pendentes',exact:true}).click();await attach();
await center().getByRole('button',{name:'Conferir dose de QA Estoque Zero, 00:02',exact:true}).click();
await page.getByRole('button',{name:'Ignorar',exact:true}).click();
const notTaken=page.getByRole('dialog',{name:'Registrar não tomada',exact:true});await notTaken.waitFor({timeout:30000});
assert.equal(await notTaken.getByLabel('Quantidade realmente administrada').count(),0);await screenshot('07-p0-non-take');
await notTaken.getByRole('button',{name:'Não tomei por falta',exact:true}).click();
const zeroId='00000000-0000-4000-8000-000000000304';
await wait(async()=>{const x=await local();return x.doses.some(d=>d.medicamento_id===zeroId&&d.ignorado_em&&!d.tomado_em&&d.motivo==='sem_estoque')&&localMed(x,zeroId).estoque_quantidade===0},'Independent non-take without stock');
await wait(()=>snapshot().rows.doseLogs.some(d=>d.medicamento_id===zeroId&&d.ignorado_em&&!d.tomado_em&&d.motivo==='sem_estoque'),'Non-take remote receipt');assert.equal(med(snapshot(),zeroId).estoque_quantidade,0);
await navigate('/hoje');await requireCenter({timeout:60000});await center().getByRole('button',{name:'Pendentes',exact:true}).click();await attach();assert.equal(await center().getByRole('button',{name:'Conferir dose de QA Estoque Zero, 00:02',exact:true}).count(),0);console.log('B2253_P0_NO_TAKE_PASS');
await center().getByRole('button',{name:'Conferir dose de QA Dose Sintetica, 00:01',exact:true}).click();await page.getByRole('button',{name:'Tomar',exact:true}).click();const reused=page.getByRole('dialog',{name:'Confirmar dose',exact:true});await reused.waitFor({timeout:30000});assert.equal(await reused.getByLabel('Quantidade realmente administrada').count(),0);await reused.getByText('Dose prevista · 1 comprimido',{exact:true}).waitFor({timeout:30000});await screenshot('08-reused-confirmation');await page.screenshot({path:path.join(logs,'08-reused-confirmation-viewport.png')});console.log('B2253_UNIT_PREVIEW_PASS');await reused.getByRole('button',{name:/Tomei conforme o planejado/}).click();await wait(async()=>{const x=await local();return x.doses.some(d=>d.medicamento_id===mid&&d.horario==='00:01'&&d.tomado_em&&d.unidade_dose==='tablet'&&d.quantidade===1)&&localMed(x,mid).estoque_quantidade===8},'Reused scoped preference');await wait(()=>med(snapshot(),mid).estoque_quantidade===8,'Reused remote receipt');console.log('B2253_UNIT_REUSE_PASS');
const batchId='00000000-0000-4000-8000-000000000404';
await navigate('/saude/medicamentos/saldo?id='+batchId+'&return_to=%2Fhoje');
await page.getByText('QA Lote Sem Unidade',{exact:true}).waitFor({timeout:60000});await page.getByLabel('Quantidade disponível agora').fill('7');await page.getByRole('button',{name:'Confirmar contagem',exact:true}).click();
await page.waitForURL(/\\/hoje(?:\\?|$)/,{timeout:120000});await requireCenter({timeout:60000});await attach();await wait(async()=>{const x=await local();return localMed(x,batchId)?.estoque_ciclo_id&&localMed(x,batchId).estoque_quantidade===7&&med(snapshot(),batchId).estoque_ciclo_id===localMed(x,batchId).estoque_ciclo_id},'Batch physical stock count ack');
await center().getByRole('button',{name:'Pendentes',exact:true}).click();
await center().getByRole('button',{name:'Revisar 2 de 2 doses',exact:true}).click();
await page.getByText('Revisar doses selecionadas',{exact:true}).waitFor({timeout:30000});
await page.getByText(/1 prontas para confirmar, 1 não confirmadas/).waitFor({timeout:30000});await screenshot('09-partial-batch-review');
await page.getByRole('button',{name:'Tomei nos horários previstos',exact:true}).click();
await wait(async()=>{const x=await local();return x.doses.some(d=>d.medicamento_id===mid&&d.horario==='00:03'&&d.tomado_em&&d.unidade_dose==='tablet'&&d.quantidade===1)&&!x.doses.some(d=>d.medicamento_id===batchId&&(d.tomado_em||d.ignorado_em))&&localMed(x,mid).estoque_quantidade===7&&localMed(x,batchId).estoque_quantidade===7},'Partial batch local');
await wait(()=>med(snapshot(),mid).estoque_quantidade===7&&snapshot().rows.doseLogs.some(d=>d.medicamento_id===mid&&d.horario==='00:03'&&d.tomado_em),'Partial batch remote');await screenshot('10-partial-batch-result');console.log('B2253_PARTIAL_BATCH_PASS');
await navigate('/?open=pending-doses');await attach();
const homeList=page.getByRole('dialog',{name:'Doses para revisar',exact:true});await homeList.waitFor({timeout:60000});const homeTarget=homeList.getByRole('region',{name:'Hoje',exact:true}).getByRole('button',{name:/QA Estoque Zero.*00:04/});await homeTarget.waitFor({timeout:30000});assert.equal(await homeTarget.count(),1);await homeTarget.click();
const homeReview=page.getByRole('dialog',{name:'Confirmar dose',exact:true});await homeReview.waitFor({timeout:30000});await homeReview.getByText(/às 00:04/).waitFor({timeout:30000});await screenshot('11-home-non-take');await homeReview.getByRole('button',{name:/Não tomei por falta/}).click();
await wait(async()=>{const x=await local();return x.doses.some(d=>d.medicamento_id===zeroId&&d.horario==='00:04'&&d.ignorado_em&&!d.tomado_em&&d.motivo==='sem_estoque')&&localMed(x,zeroId).estoque_quantidade===0},'Home non-take local');
await wait(()=>snapshot().rows.doseLogs.some(d=>d.medicamento_id===zeroId&&d.horario==='00:04'&&d.ignorado_em&&!d.tomado_em&&d.motivo==='sem_estoque'),'Home non-take remote');assert.equal(med(snapshot(),zeroId).estoque_quantidade,0);console.log('B2253_HOME_NO_TAKE_PASS');
await navigate('/');await page.getByText('Início',{exact:true}).first().waitFor({timeout:60000});await screenshot('11-home');await page.screenshot({path:path.join(logs,'11-home-viewport.png')});
await navigate('/hoje');await requireCenter({timeout:60000});await screenshot('12-today');await page.screenshot({path:path.join(logs,'12-today-viewport.png')});
const brainRail=page.getByRole('button',{name:'Ir para brain',exact:true});if(await brainRail.isVisible()){await brainRail.click();await screenshot('13-brain');}
await navigate('/saude/medicamentos');await page.getByText('QA Dose Sintetica',{exact:false}).first().waitFor({timeout:60000});await screenshot('14-medicamentos');await page.screenshot({path:path.join(logs,'14-medicamentos-viewport.png')});
await navigate('/saude/medicamentos/editar?id='+mid+'&intent=basico');await page.locator('main.vault-form-tail-r03').waitFor({timeout:60000});await page.waitForFunction(()=>document.querySelector('.vault-app-shell-r03')?.getAttribute('data-vault-footer-r03')==='ready',null,{timeout:30000});
for(const width of [320,390,430]){await page.setViewportSize({width,height:844});await page.waitForTimeout(200);const g=await page.evaluate(()=>{const shell=document.querySelector('.vault-app-shell-r03'),tail=document.querySelector('main.vault-form-tail-r03'),footer=document.querySelector('.vault-form-footer-r03');return {reserve:parseFloat(getComputedStyle(shell).getPropertyValue('--vault-footer-obstruction-r03')),padding:parseFloat(getComputedStyle(tail).paddingBottom),footer:footer.getBoundingClientRect().height,viewport:document.documentElement.clientWidth,scrollWidth:document.documentElement.scrollWidth}});assert(Number.isFinite(g.reserve)&&g.padding>=g.reserve&&g.padding<=g.reserve+16&&g.scrollWidth<=g.viewport+1,JSON.stringify(g));await screenshot('15-editor-'+width);console.log('B2253_GEOMETRY_REAL '+width+' '+JSON.stringify(g));}console.log('B2253_REAL_FORM_GEOMETRY_PASS');
"""
replace(anchor,anchor+extra)
src.write_text(s)
run=p/'run.sh';s=run.read_text()
anchor='UI_SEED_SQL\npsql_lab < "$p/migration-03-r6-candidate.sql"'
assert s.count(anchor)==1
s=s.replace(anchor,"""INSERT INTO public.medicamentos(id,user_id,person_id,nome,dosagem,tipo_uso,status,estoque_quantidade,estoque_unidade_medida,estoque_unidade_por_dose,estoque_horarios,estoque_data_referencia,tratamento_ids,cid_ids,forma_farmaceutica) VALUES('00000000-0000-4000-8000-000000000304','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','QA Estoque Zero','1 unidade','continuo','ativo',0,'comprimido',1,ARRAY['00:02','00:04'],current_date-1,ARRAY[]::text[],ARRAY[]::text[],'comprimido');
"""+anchor)
assert s.count("ARRAY['00:00','00:01']")==1
s=s.replace("ARRAY['00:00','00:01']","ARRAY['00:00','00:01','00:03']")
s=s.replace(anchor,"""INSERT INTO public.medicamentos(id,user_id,person_id,nome,dosagem,tipo_uso,status,estoque_quantidade,estoque_unidade_medida,estoque_unidade_por_dose,estoque_horarios,estoque_data_referencia,tratamento_ids,cid_ids,forma_farmaceutica) VALUES('00000000-0000-4000-8000-000000000404','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000002','QA Lote Sem Unidade','1 unidade','continuo','ativo',7,'comprimido',1,ARRAY['00:03'],current_date-1,ARRAY[]::text[],ARRAY[]::text[],'comprimido');
"""+anchor)
run.write_text(s)
