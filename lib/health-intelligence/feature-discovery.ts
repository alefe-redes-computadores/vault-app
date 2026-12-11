/** CD07/CX01: a read-only capability inventory and scoped projection.
 * No new Brain, clinical writes, notifications, provider queries or telemetry.
 * Entry points are verified against actual app routes by the candidate gate. */
import type {HealthInsightContext} from "@/lib/health-insights";
export const FEATURE_GROUPS=[
 {id:"organize",title:"Organizar meu cuidado",items:[
  {id:"review",label:"Revisar registros anteriores",purpose:"Organize vários dias em uma sessão, confirmando somente o que aconteceu.",href:"/?open=care-continuity",tone:"routine"},
  {id:"supply",label:"Planejar fornecimento",purpose:"Consulte planejamento, retiradas e aquisições em conjunto.",href:"/saude/fornecimento",tone:"supply"},
  {id:"prescriptions",label:"Consultar receitas e aquisições",purpose:"Encontre documentos e histórico de fornecimento já cadastrados.",href:"/saude/renovacao",tone:"document"},
  {id:"withdrawals",label:"Conferir retiradas",purpose:"Veja compromissos e registros de recebimento separadamente.",href:"/saude/retiradas",tone:"supply"},
  {id:"medications",label:"Consultar medicamentos",purpose:"Acesse cadastros e informações vinculadas sem alterar o tratamento.",href:"/saude/medicamentos",tone:"routine"},
 ]},
 {id:"prepare",title:"Preparar consultas e organizar documentos",items:[
  {id:"reports",label:"Organizar informações para uma consulta",purpose:"Consulte os relatórios existentes da pessoa ativa.",href:"/saude/relatorios",tone:"document"},
  {id:"timeline",label:"Rever a história do cuidado",purpose:"Navegue pelos acontecimentos registrados em ordem temporal.",href:"/saude/timeline",tone:"record"},
  {id:"documents",label:"Encontrar documentos de saúde",purpose:"Consulte receitas, laudos e outros documentos guardados.",href:"/saude/documentos",tone:"document"},
  {id:"consultations",label:"Organizar consultas",purpose:"Consulte compromissos, detalhes e registros anteriores.",href:"/saude/consultas",tone:"record"},
  {id:"exams",label:"Organizar exames",purpose:"Acesse os exames cadastrados e seus detalhes.",href:"/saude/exames",tone:"record"},
 ]},
 {id:"follow",title:"Conhecer meu histórico e recursos de acompanhamento",items:[
  {id:"treatments",label:"Acessar tratamentos registrados",purpose:"Consulte os vínculos do tratamento existente.",href:"/saude/tratamentos",tone:"routine"},
  {id:"records",label:"Consultar registros de saúde",purpose:"Veja observações e medições registradas, sem presumir dados ausentes.",href:"/saude/registros",tone:"record"},
  {id:"journal",label:"Conhecer o diário privado",purpose:"Um espaço opcional para escrever com suas palavras, sem análise automática.",href:"/saude/diario",tone:"record"},
  {id:"evidence",label:"Consultar alertas e evidências",purpose:"Veja as observações e limitações do Brain em sua central existente.",href:"/inteligencia/alertas",tone:"brain"},
 ]},
] as const;
export type DiscoveryTone="routine"|"supply"|"document"|"record"|"brain";
export type FeatureOpportunity={id:string;label:string;reason:string;href:string;tone:DiscoveryTone;signature:string};
type Scope={user_id:string;person_id:string};
type Owned={id?:string;user_id?:string;person_id?:string;deleted_at?:string|null};
const civil=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v+"T12:00:00Z").toISOString().slice(0,10)===v;
const validId=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=512&&v.trim()===v&&!/[\u0000-\u001f\u007f]/.test(v);
function owned<T extends Owned>(rows:readonly T[],scope:Scope):Array<T&{id:string}>{
 const ids=new Map<string,T&{id:string}>(),ambiguous=new Set<string>();
 for(const row of rows)if(row.user_id===scope.user_id&&row.person_id===scope.person_id&&!row.deleted_at&&validId(row.id)){
  if(ids.has(row.id))ambiguous.add(row.id);else ids.set(row.id,row as T&{id:string});
 }
 for(const id of ambiguous)ids.delete(id);
 return [...ids.values()];
}
const newest=<T extends {id:string}>(rows:readonly T[],date:(row:T)=>string)=>[...rows].sort((a,b)=>date(b).localeCompare(date(a))||a.id.localeCompare(b.id))[0];
const target=(path:string,id:string)=>path+"?id="+encodeURIComponent(id);
export function projectFeatureOpportunities(ctx:HealthInsightContext|null,scope:Scope):FeatureOpportunity[]{
 if(!ctx||!scope.user_id||!scope.person_id||ctx.userId!==scope.user_id||ctx.personId!==scope.person_id||!civil(ctx.hoje))return [];
 const day=ctx.hoje, result:FeatureOpportunity[]=[];
 const add=(id:string,label:string,reason:string,href:string,tone:DiscoveryTone,material:readonly unknown[])=>result.push({id,label,reason,href,tone,signature:JSON.stringify([scope.user_id,scope.person_id,id,...material])});
 const meds=new Map(owned(ctx.medicamentos,scope).map(row=>[row.id,row]));
 const docs=owned(ctx.documentos,scope);
 const docMap=new Map(docs.map(row=>[row.id,row]));
 const acquisitions=owned(ctx.renovacoes,scope);
 const linked=newest(acquisitions.filter(row=>civil(row.data)&&row.data<=day&&validId(row.document_id)&&docMap.get(row.document_id)?.type==="receita"&&meds.has(row.medicamento_id)),row=>row.data);
 if(linked&&linked.document_id){
  const doc=docMap.get(linked.document_id)!;
  if(doc.category_id==="saude")add("linked-prescription","Receita vinculada ao histórico","Há uma receita ligada por cadastro ao histórico deste medicamento. Você pode consultar o documento original.",target("/saude/documentos/detalhes",doc.id),"document",[linked.id,linked.medicamento_id,doc.id,linked.data]);
 }
 const visits=owned(ctx.consultas,scope);
 const visit=newest(visits.filter(row=>row.status==="realizada"&&civil(row.data)&&row.data<=day&&validId(row.document_id)&&docMap.get(row.document_id)?.category_id==="saude"),row=>row.data);
 if(visit&&visit.document_id)add("visit-document","Documento de consulta disponível","Uma consulta registrada possui um documento de saúde vinculado.",target("/saude/documentos/detalhes",visit.document_id),"document",[visit.id,visit.document_id,visit.data]);
 // Only a future open commitment is a discovery opportunity here. Current and
 // overdue commitments remain with the existing care-plan/notification authority.
 const withdrawal=owned(ctx.retiradas,scope).filter(row=>row.status==="agendada"&&!row.realizada_em&&!row.renovacao_realizada_id&&civil(row.data)&&row.data>day&&meds.has(row.medicamento_id)).sort((a,b)=>a.data.localeCompare(b.data)||a.id.localeCompare(b.id))[0];
 if(withdrawal)add("future-withdrawal","Consultar retirada planejada","Existe uma retirada futura registrada. O detalhe reúne as informações do planejamento.",target("/saude/retiradas/detalhes",withdrawal.id),"supply",[withdrawal.id,withdrawal.medicamento_id,withdrawal.data,withdrawal.horario??null]);
 const treatment=newest(owned(ctx.tratamentos,scope).filter(row=>row.status==="ativo"&&civil(row.data_inicio)&&row.data_inicio<=day&&Date.parse(day+"T12:00:00Z")-Date.parse(row.data_inicio+"T12:00:00Z")<=14*86400000),row=>row.data_inicio??"");
 if(treatment)add("treatment-context","Conheça os vínculos do tratamento","Há um tratamento ativo com data de início registrada nas últimas duas semanas. Consulte os detalhes existentes, se desejar.",target("/saude/tratamentos/detalhes",treatment.id),"routine",[treatment.id,treatment.data_inicio]);
 // The import bridge verifies the Samsung origin, not the physical sensor.
 // Do not infer Watch/Ring identity from a configured metric device.
 const sleep=newest(owned(ctx.registrosSaude,scope).filter(row=>row.tipo==="sono"&&row.source==="health_connect"&&typeof row.source_record_id==="string"&&row.source_record_id.startsWith("com.sec.android.app.shealth:sono:")&&civil(row.data)&&row.data<=day),row=>row.data+" "+row.horario);
 if(sleep)add("imported-sleep","Consultar registro de sono","Há um registro de sono importado do Samsung Health. O aparelho de origem não está identificado por esta informação.",target("/saude/registros/detalhes",sleep.id),"record",[sleep.id,sleep.source_record_id,sleep.data,sleep.horario]);
 return result;
}
