/** M3 P1 — read model local, nunca muta os registros CareFlow M2. */
import type { CareFlowEventM2, CareFlowKindM2 } from '@/lib/careflow-m2/domain';
import { isIsoDateM2 } from '@/lib/careflow-m2/domain';
export const CAREFLOW_KINDS_M3:readonly CareFlowKindM2[]=['exam_order','exam_item','exam_status','exam_result','monitor_plan','monitor_reading','monitor_note'];
const label:Record<CareFlowKindM2,string>={
  exam_order:'Pedido de exames',exam_item:'Exame selecionado',exam_status:'Situação de exame',exam_result:'Resultado informado',
  monitor_plan:'Plano de acompanhamento',monitor_reading:'Aferição vinculada',monitor_note:'Observação vinculada'
};
export type CareFlowTimelineRowM3={id:string;kind:CareFlowKindM2;date:string;dateSource:'evento'|'cadastro';title:string;details:string;parentId:string|null;relatedId:string|null};
const safe=(x:unknown,max=140)=>typeof x==='string'?x.replace(/[\u0000-\u001f\u007f]/g,' ').trim().slice(0,max):'';
const human=(s:string)=>s.replace(/\bhealth_connect\b/g,'Health Connect / dispositivo conectado').replace(/\bhealth_record\b/g,'Registro de saúde').replace(/\bconsultation\b/g,'Consulta médica').replace(/\bscheduled\b/g,'Programada').replace(/\bpatient_confirmed\b/gi,'Informado pela pessoa');
export function buildCareFlowTimelineM3(events:readonly CareFlowEventM2[],ownerId:string,personId:string,registros:readonly {id?:string;user_id?:string;person_id?:string;nome:string;data:string;horario?:string;tipo?:string;categoria?:string;valor_medicao?:string;intensidade?:number|null;observacoes?:string|null}[]=[]):CareFlowTimelineRowM3[]{
  if(!ownerId||!personId)return [];
  const scoped=events.filter(e=>e.user_id===ownerId&&e.person_id===personId&&CAREFLOW_KINDS_M3.includes(e.kind));
  type RowH = (typeof registros)[number];
  type BucketH = {first?:RowH;pressure?:RowH;symptom?:RowH};
  // Bound temporary storage by referenced IDs, never by total personal history.
  function referencedRows(){
    if(scoped.length<32||registros.length<40)return;
    const wanted=new Map<string,BucketH>();
    let probes=0;
    for(const event of scoped){
      if(event.kind!=="monitor_note"||!event.related_id)continue;
      if(event.payload.link==="pressure_context_explicit"){
        const symptom=safe(event.payload.symptom_id,180);
        if(symptom&&!wanted.has(symptom))wanted.set(symptom,{});
      }else if(event.payload.link!=="consultation_to_existing_symptom")continue;
      probes++;
      if(!wanted.has(event.related_id))wanted.set(event.related_id,{});
    }
    if(probes<32)return;
    for(const row of registros){
      if(!row.id||row.user_id!==ownerId||row.person_id!==personId)continue;
      const bucket=wanted.get(row.id);
      if(!bucket)continue;
      bucket.first??=row;
      if(row.tipo==="pressao_arterial")bucket.pressure??=row;
      if(row.categoria==="sintoma")bucket.symptom??=row;
    }
    return wanted;
  }
  const byId=referencedRows();
  return scoped
    .map(e=>{
      const proposed=safe(e.payload.date,10)||safe(e.payload.start,10);
      const withDate=isIsoDateM2(proposed);
      const linked=e.kind==='monitor_note'&&e.related_id&&e.payload.link==='consultation_to_existing_symptom'
        ? (byId?byId.get(e.related_id)?.first:registros.find(r=>r.id===e.related_id&&r.user_id===ownerId&&r.person_id===personId)):undefined;
      const pressure=e.kind==='monitor_note'&&e.payload.link==='pressure_context_explicit'&&e.related_id
        ? (byId?byId.get(e.related_id)?.pressure:registros.find(r=>r.id===e.related_id&&r.user_id===ownerId&&r.person_id===personId&&r.tipo==='pressao_arterial')):undefined;
      const symptomId=safe(e.payload.symptom_id,180);
      const notedSymptom=pressure&&symptomId?(byId?byId.get(symptomId)?.symptom:registros.find(r=>r.id===symptomId&&r.user_id===ownerId&&r.person_id===personId&&r.categoria==='sintoma')):undefined;
      const date=(linked||pressure)&&isIsoDateM2((linked||pressure)!.data)?(linked||pressure)!.data:withDate?proposed:safe(e.created_at,10);
      const title=linked?`Sintoma · ${safe(linked.nome,100)}`:pressure?'Pressão arterial · contexto declarado':safe(e.payload.title)||safe(e.payload.name)|| (e.kind==='monitor_note'&&e.payload.link==='consultation_to_existing_symptom'?'Vínculo de sintoma a revisar':label[e.kind]);
      const details=[safe(e.payload.result),safe(e.payload.state),safe(e.payload.note),safe(e.payload.source)].map(human)
        .filter(Boolean).join(' · ')+(linked?` · ${linked.intensidade==null?'Intensidade não informada':`Intensidade ${linked.intensidade}/10`}${linked.horario?` · ${linked.horario}`:''}${linked.observacoes?` · ${safe(linked.observacoes,140)}`:''}`:'')+(pressure?` · Medição informada: ${safe(pressure.valor_medicao,50)||'valor não disponível'}${notedSymptom?` · Sintoma declarado: ${safe(notedSymptom.nome,80)}`:''}${e.parent_id?' · Consulta selecionada':''} · Sem inferência causal`: '');
      return {id:e.id,kind:e.kind,date,dateSource:(Boolean((linked||pressure)&&isIsoDateM2((linked||pressure)!.data))||withDate)?'evento' as const:'cadastro' as const,
        title,details,parentId:e.parent_id,relatedId:e.related_id};
    }).sort((a,b)=>b.date.localeCompare(a.date)||a.id.localeCompare(b.id));
}
export async function makeCareFlowTimelinePdfM3(personName:string,rows:readonly CareFlowTimelineRowM3[]):Promise<Blob>{
  const {default:jsPDF}=await import('jspdf');
  const pdf=new jsPDF({format:'a4',unit:'mm',compress:true});let y=18;
  const clean=(s:string)=>s.replace(/[\u0000-\u001f\u007f]/g,' ').trim();
  function line(s:string,bold=false){
    pdf.setFont('helvetica',bold?'bold':'normal');pdf.setFontSize(bold?11:9);
    for(const part of pdf.splitTextToSize(clean(s),174) as string[]){if(y>275){pdf.addPage();y=18;}pdf.text(part,18,y);y+=bold?6:5;}
    y+=1;
  }
  line('VAULT · CAREFLOW | LINHA DO TEMPO LOCAL',true);
  line(`Pessoa: ${personName} · ${rows.length} evento(s) selecionado(s)`);
  line('Dados declarados ou vinculados no aplicativo. Não representam diagnóstico nem confirmação de uso.');
  if(rows.length===0)line('Sem registros selecionados para a linha do tempo.');
  for(const row of rows.slice(0,500)){
    line(`${/^\d{4}-\d{2}-\d{2}$/.test(row.date)?row.date.split('-').reverse().join('/'):row.date} (${row.dateSource==='evento'?'data informada':'data do cadastro'}) · ${row.title}`,true);
    line(`${label[row.kind]}${row.details?' · '+row.details:''}`);
  }
  line('Ausência de registro não prova ausência de evento. Compartilhamento somente após ação da pessoa.');
  return pdf.output('blob');
}
