/** CD07/CX01: a read-only capability inventory and scoped projection.
 * No new Brain, clinical writes, notifications, provider queries or telemetry.
 * Entry points are verified against actual app routes by the candidate gate. */
import {clinicalCapabilityHrefM150,clinicalCapabilitiesM150} from "@/lib/navigation/clinical-directory-m150";
import type {HealthInsightContext} from "@/lib/health-insights";
import {canonicalExamRoute,scopedCanonicalExamRows} from "@/lib/health-intelligence/canonical-exam-context";
import {hasIndependentAcquisitionDecision} from "@/lib/health-supply/independent-acquisition";
import {isFutureAcquisition} from "@/lib/health-supply/renewal-event";
import {withReturnTarget} from "@/lib/navigation/return-context";
export const FEATURE_GROUPS=[
 {id:"organize",title:"Organizar meu cuidado",items:[
  {id:"review",label:"Revisar registros anteriores",purpose:"Organize vários dias em uma sessão, confirmando somente o que aconteceu.",href:"/?open=care-continuity",tone:"routine"},
  {id:"supply",label:"Planejar fornecimento",purpose:"Consulte planejamento, retiradas e aquisições em conjunto.",href:clinicalCapabilityHrefM150("fornecimento"),tone:"supply"},
  {id:"prescriptions",label:"Consultar receitas e aquisições",purpose:"Encontre documentos e histórico de fornecimento já cadastrados.",href:clinicalCapabilityHrefM150("renovacao"),tone:"document"},
  {id:"withdrawals",label:"Conferir retiradas",purpose:"Veja compromissos e registros de recebimento separadamente.",href:clinicalCapabilityHrefM150("retiradas"),tone:"supply"},
  {id:"medications",label:"Consultar medicamentos",purpose:"Acesse cadastros e informações vinculadas sem alterar o tratamento.",href:clinicalCapabilityHrefM150("medicamentos"),tone:"routine"},
 ]},
 {id:"prepare",title:"Preparar consultas e organizar documentos",items:[
  {id:"reports",label:"Organizar informações para uma consulta",purpose:"Consulte os relatórios existentes da pessoa ativa.",href:clinicalCapabilityHrefM150("relatorio"),tone:"document"},
  {id:"timeline",label:"Rever a história do cuidado",purpose:"Navegue pelos acontecimentos registrados em ordem temporal.",href:clinicalCapabilityHrefM150("linha-registros"),tone:"record"},
  {id:"documents",label:"Encontrar documentos de saúde",purpose:"Consulte receitas, laudos e outros documentos guardados.",href:clinicalCapabilityHrefM150("documentos"),tone:"document"},
  {id:"consultations",label:"Organizar consultas",purpose:"Consulte compromissos, detalhes e registros anteriores.",href:clinicalCapabilityHrefM150("consultas"),tone:"record"},
  {id:"exams",label:"Organizar exames",purpose:"Acesse os exames cadastrados e seus detalhes.",href:clinicalCapabilityHrefM150("exames"),tone:"record"},
 ]},
 {id:"follow",title:"Conhecer meu histórico e recursos de acompanhamento",items:[
  {id:"treatments",label:"Acessar tratamentos registrados",purpose:"Consulte os vínculos do tratamento existente.",href:clinicalCapabilityHrefM150("tratamentos"),tone:"routine"},
  {id:"records",label:"Consultar registros de saúde",purpose:"Veja observações e medições registradas, sem presumir dados ausentes.",href:clinicalCapabilityHrefM150("registros"),tone:"record"},
  {id:"journal",label:"Conhecer o diário privado",purpose:"Um espaço opcional para escrever com suas palavras, sem análise automática.",href:clinicalCapabilityHrefM150("diario-pessoal"),tone:"record"},
  {id:"evidence",label:"Consultar alertas e evidências",purpose:"Veja as observações e limitações do Brain em sua central existente.",href:"/inteligencia/alertas",tone:"brain"},
  {id:"history",label:"Consultar a linha clínica",purpose:"Explore fatos registrados por data e categoria.",href:clinicalCapabilityHrefM150("linha-clinica"),tone:"record"},
  {id:"rehab",label:"Organizar reabilitação",purpose:"Consulte programas e acompanhamentos cadastrados.",href:clinicalCapabilityHrefM150("reabilitacao"),tone:"record"},
  {id:"surgeries",label:"Rever cirurgias registradas",purpose:"Consulte procedimentos, histórico e documentos relacionados.",href:clinicalCapabilityHrefM150("cirurgias"),tone:"record"},
 ]},
 {id:"connected",title:"Encontrar registros e ferramentas de saúde conectada",items:[
  {id:"health",label:"Consultar Minha Saúde",purpose:"Veja as medições e origens registradas no painel existente.",href:"/saude/minha-saude",tone:"record"},
  {id:"vital",label:"Conhecer o Vital",purpose:"Consulte as ferramentas de organização e registros disponíveis no Vital.",href:clinicalCapabilityHrefM150("vital"),tone:"record"},
  {id:"network",label:"Encontrar minha rede de saúde",purpose:"Acesse profissionais, estabelecimentos e demais cadastros da rede.",href:clinicalCapabilityHrefM150("rede"),tone:"record"},
  {id:"reminders",label:"Gerenciar lembretes",purpose:"Consulte os controles de horários e preferências já existentes.",href:clinicalCapabilityHrefM150("lembretes"),tone:"routine"},
  {id:"exams-order",label:"Organizar pedidos de exames",purpose:"Consulte pedidos, sessões e resultados na área correspondente.",href:clinicalCapabilityHrefM150("pedidos-exames"),tone:"record"},
 ]},
] as const;
/** All existing Map capabilities are known to discovery, including resources
 * intentionally not promoted as suggestions. No new menu or external fetch.
 * Route existence does not imply write authority, entitlement or clinical need. */
export const FEATURE_CAPABILITY_REGISTRY=(()=>{
 const byRoute=new Map(FEATURE_GROUPS.flatMap(group=>group.items.map(item=>[item.href,item] as const)) as readonly (readonly [string,typeof FEATURE_GROUPS[number]["items"][number]])[]);
 const mapped=clinicalCapabilitiesM150().map(({entry,domain})=>({
  id:"map:"+entry.id,domain,href:entry.href,label:entry.label,purpose:entry.description,
  discoveryId:byRoute.get(entry.href)?.id??null,policy:byRoute.has(entry.href)?"curated":"directory-only",
  scope:"active-person",authority:"destination",availability:"existing-route",provenance:"clinical-directory"
 } as const));
 const routes=new Set(mapped.map(item=>item.href));
 const extensions=FEATURE_GROUPS.flatMap(group=>group.items.filter(item=>!routes.has(item.href)).map(item=>({
  id:"brain:"+item.id,domain:group.id,href:item.href,label:item.label,purpose:item.purpose,discoveryId:item.id,
  policy:"curated",scope:"active-person",authority:"destination",availability:"existing-route",provenance:"discovery"
 } as const)));
 return Object.freeze([...mapped,...extensions]);
})();
export type DiscoveryTone="routine"|"supply"|"document"|"record"|"brain";
export type FeatureOpportunity={id:string;label:string;reason:string;href:string;tone:DiscoveryTone;signature:string;entityName?:string};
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
// PERF: retain exactly the original date-descending / id-ascending tie rule
// without allocating and sorting an entire copy for a single winner.
function newest<T extends {id:string}>(rows:readonly T[],date:(row:T)=>string):T|undefined{
 let best:T|undefined,bestDate="";
 for(const row of rows){const day=date(row);if(!best||day.localeCompare(bestDate)>0||(day===bestDate&&row.id.localeCompare(best.id)<0)){best=row;bestDate=day;}}
 return best;
}
const target=(path:string,id:string)=>path+"?id="+encodeURIComponent(id);
export function projectFeatureOpportunities(ctx:HealthInsightContext|null,scope:Scope):FeatureOpportunity[]{
 if(!ctx||!scope.user_id||!scope.person_id||ctx.userId!==scope.user_id||ctx.personId!==scope.person_id||!civil(ctx.hoje))return [];
 const day=ctx.hoje, result:FeatureOpportunity[]=[];
 const add=(id:string,label:string,reason:string,href:string,tone:DiscoveryTone,material:readonly unknown[],entityName?:string)=>result.push({id,label,reason,href,tone,signature:JSON.stringify([scope.user_id,scope.person_id,id,...material]),...(entityName?{entityName}:{})});
 const meds=new Map(owned(ctx.medicamentos,scope).map(row=>[row.id,row]));
 const docs=owned(ctx.documentos,scope);
 const docMap=new Map(docs.map(row=>[row.id,row]));
 const acquisitions=owned(ctx.renovacoes,scope);
 const acquisitionMap=new Map(acquisitions.map(row=>[row.id,row]));
 const linked=newest(acquisitions.filter(row=>civil(row.data)&&row.data<=day&&validId(row.document_id)&&docMap.get(row.document_id)?.type==="receita"&&docMap.get(row.document_id)?.category_id==="saude"&&meds.has(row.medicamento_id)),row=>row.data);
 if(linked&&linked.document_id){
  const doc=docMap.get(linked.document_id)!;
  if(doc.category_id==="saude")add("linked-prescription","Receita vinculada ao histórico","Há uma receita ligada por cadastro ao histórico deste medicamento. Você pode consultar o documento original.",target("/saude/documentos/detalhes",doc.id),"document",[linked.id,linked.medicamento_id,doc.id,linked.data],meds.get(linked.medicamento_id)?.nome);
 }
 // An explicit historical prescription link is documentary evidence,
 // not evidence of treatment change, acquisition or actual administration.
 const replacement=newest(owned(ctx.prescriptionLinks??[],scope).filter(row=>{
  const previous=acquisitionMap.get(row.renovacao_anterior_id),current=acquisitionMap.get(row.renovacao_atual_id);
  return !!previous&&!!current&&previous.id!==current.id&&meds.has(row.medicamento_id)&&
   previous.medicamento_id===row.medicamento_id&&current.medicamento_id===row.medicamento_id&&
   civil(previous.data)&&civil(current.data)&&previous.data<=current.data&&current.data<=day&&
   ["renovacao","substituicao"].includes(row.tipo)&&civil(row.updated_at?.slice(0,10))&&row.updated_at.slice(0,10)<=day;
 }),row=>row.updated_at);
 if(replacement)add("prescription-history","Consultar histórico de receitas vinculadas","Dois registros de receita possuem um vínculo explícito no histórico. Esse vínculo não comprova aquisição ou alteração do tratamento.",target("/saude/renovacao/detalhes",replacement.renovacao_atual_id),"document",[replacement.id,replacement.renovacao_anterior_id,replacement.renovacao_atual_id,replacement.tipo,replacement.updated_at]);
 // Explicit supply document relationships: no assumption of delivery, authorization or receipt.
 const supply=ctx.fornecimento;
 if(supply){
  const processes=new Map(owned(supply.processos,scope).filter(row=>row.status==="ativo").map(row=>[row.id,row]));
  const cycles=new Map(owned(supply.ciclos,scope).filter(row=>row.status!=="encerrado"&&processes.has(row.processo_id)).map(row=>[row.id,row]));
  const linkedCycles=new Set(owned(supply.itens,scope).filter(row=>meds.has(row.medicamento_id)&&cycles.get(row.ciclo_id)?.processo_id===row.processo_id).map(row=>row.ciclo_id));
  const evidence=newest(owned(supply.documentos,scope).filter(row=>linkedCycles.has(row.ciclo_id)&&cycles.get(row.ciclo_id)?.processo_id===row.processo_id&&docMap.get(row.document_id)?.category_id==="saude"&&civil(row.updated_at?.slice(0,10))&&row.updated_at.slice(0,10)<=day),row=>row.updated_at);
  if(evidence)add("supply-document","Consultar documento de fornecimento","Existe um documento de saúde vinculado a um processo ativo e a um ciclo com medicamento cadastrado. Consulte o arquivo sem presumir autorização ou entrega.",target("/saude/documentos/detalhes",evidence.document_id),"document",[evidence.id,evidence.processo_id,evidence.ciclo_id,evidence.document_id,evidence.estado,evidence.updated_at]);
 }
 // Explicit independent receipt provenance, never inferred from the source alone.
 const independent=newest(acquisitions.filter(row=>row.tipo_aquisicao==="comprado"&&
  civil(row.data_aquisicao)&&row.data_aquisicao<=day&&!isFutureAcquisition(row,day)&&
  meds.has(row.medicamento_id)&&hasIndependentAcquisitionDecision(row.observacoes)),row=>row.data_aquisicao??"");
 if(independent)add("independent-supply-history","Consultar histórico de fornecimento","O registro informa que o fornecimento habitual foi mantido naquela aquisição. Consulte o acontecimento registrado; ele não confirma outro compromisso.",target("/saude/renovacao/detalhes",independent.id),"supply",[independent.id,independent.medicamento_id,independent.data_aquisicao,independent.tipo_aquisicao,independent.farmacia_id??null,independent.updated_at??null],meds.get(independent.medicamento_id)?.nome);
 const visits=owned(ctx.consultas,scope);
 // Reuse scoped canonical order identities; the link is not a clinical result.
 if(ctx.canonicalExams){
  const visitMap=new Map(visits.filter(row=>civil(row.data)&&row.data<=day&&row.status==="realizada").map(row=>[row.id,row]));
  const orders=new Map(scopedCanonicalExamRows(ctx).filter(row=>validId(row.order.id)&&civil(row.order.created_at?.slice(0,10))&&row.order.created_at.slice(0,10)<=day).map(row=>[row.order.id,row]));
  const related=newest(owned(ctx.canonicalExams.consultationLinks,scope).filter(row=>
   orders.has(row.order_id)&&visitMap.has(row.consultation_id)&&["origin","review"].includes(row.role)&&
   civil(row.updated_at?.slice(0,10))&&row.updated_at.slice(0,10)<=day),row=>row.updated_at);
  if(related)add("consultation-exam-order","Consultar pedido de exames vinculado","Uma consulta realizada e um pedido de exames possuem vínculo explícito. Isso não comprova coleta ou resultado.",canonicalExamRoute(related.order_id),"record",[related.id,related.consultation_id,related.order_id,related.role,related.updated_at]);
 }
 const visit=newest(visits.filter(row=>row.status==="realizada"&&civil(row.data)&&row.data<=day&&validId(row.document_id)&&docMap.get(row.document_id)?.category_id==="saude"),row=>row.data);
 if(visit&&visit.document_id)add("visit-document","Documento de consulta disponível","Uma consulta registrada possui um documento de saúde vinculado.",target("/saude/documentos/detalhes",visit.document_id),"document",[visit.id,visit.document_id,visit.data],visit.especialidade);
 // Only a future open commitment is a discovery opportunity here. Current and
 // overdue commitments remain with the existing care-plan/notification authority.
 const withdrawal=owned(ctx.retiradas,scope).filter(row=>row.status==="agendada"&&!row.realizada_em&&!row.renovacao_realizada_id&&civil(row.data)&&row.data>day&&meds.has(row.medicamento_id)).sort((a,b)=>a.data.localeCompare(b.data)||a.id.localeCompare(b.id))[0];
 if(withdrawal)add("future-withdrawal","Consultar retirada planejada","Existe uma retirada futura registrada. O detalhe reúne as informações do planejamento.",target("/saude/retiradas/detalhes",withdrawal.id),"supply",[withdrawal.id,withdrawal.medicamento_id,withdrawal.data,withdrawal.horario??null],meds.get(withdrawal.medicamento_id)?.nome);
 const treatment=newest(owned(ctx.tratamentos,scope).filter(row=>row.status==="ativo"&&civil(row.data_inicio)&&row.data_inicio<=day&&Date.parse(day+"T12:00:00Z")-Date.parse(row.data_inicio+"T12:00:00Z")<=14*86400000),row=>row.data_inicio??"");
 if(treatment)add("treatment-context","Conheça os vínculos do tratamento","Há um tratamento ativo com data de início registrada nas últimas duas semanas. Consulte os detalhes existentes, se desejar.",target("/saude/tratamentos/detalhes",treatment.id),"routine",[treatment.id,treatment.data_inicio],treatment.nome);
 // The import bridge verifies the Samsung origin, not the physical sensor.
 // Do not infer Watch/Ring identity from a configured metric device.
 const sleep=newest(owned(ctx.registrosSaude,scope).filter(row=>row.tipo==="sono"&&row.source==="health_connect"&&typeof row.source_record_id==="string"&&row.source_record_id.startsWith("com.sec.android.app.shealth:sono:")&&civil(row.data)&&row.data<=day),row=>row.data+" "+row.horario);
 if(sleep)add("imported-sleep","Consultar registro de sono","Há um registro de sono importado do Samsung Health. O aparelho de origem não está identificado por esta informação.",target("/saude/registros/detalhes",sleep.id),"record",[sleep.id,sleep.source_record_id,sleep.data,sleep.horario]);
 const exam=newest(owned(ctx.exames??[],scope).filter(row=>civil(row.data)&&row.data<=day&&validId(row.document_id)&&docMap.get(row.document_id)?.category_id==="saude"),row=>row.data);
 if(exam&&exam.document_id)add("exam-document","Consultar documento de exame","Um exame registrado possui um documento de saúde vinculado. Consulte o arquivo original, sem presumir resultado.",target("/saude/documentos/detalhes",exam.document_id),"document",[exam.id,exam.document_id,exam.data],exam.nome);
 const surgery=newest(owned(ctx.cirurgias??[],scope).filter(row=>row.status==="realizada"&&civil(row.data)&&row.data<=day&&validId(row.document_id)&&docMap.get(row.document_id)?.category_id==="saude"),row=>row.data);
 if(surgery&&surgery.document_id)add("surgery-document","Consultar documento de procedimento","Há um procedimento registrado como realizado com documento de saúde relacionado.",target("/saude/documentos/detalhes",surgery.document_id),"document",[surgery.id,surgery.document_id,surgery.data],surgery.procedimento);
 const registered=newest(owned(ctx.registrosSaude,scope).filter(row=>row.tipo!=="sono"&&row.source==="health_connect"&&typeof row.source_record_id==="string"&&row.source_record_id.startsWith("com.sec.android.app.shealth:"+row.tipo+":")&&civil(row.data)&&row.data<=day),row=>row.data+" "+row.horario);
 if(registered)add("imported-record","Consultar registro recebido","Há um registro importado do Samsung Health. O aparelho físico não é identificado por esta origem.",target("/saude/registros/detalhes",registered.id),"record",[registered.id,registered.source_record_id,registered.data,registered.horario]);
 // Do not present two cards for the same destination even when independent
 // verified relationships lead to it. No claim that either relationship ceased.
 const seen=new Set<string>();return result.filter(item=>{if(seen.has(item.href))return false;seen.add(item.href);return true;});
}

/** Presentation limit applies only after material dismissal and eligibility. */
export function visibleFeatureOpportunities(items:readonly FeatureOpportunity[],dismissed:ReadonlySet<string>,expanded=false){
 const eligible=items.filter(item=>!dismissed.has(item.id));
 return expanded?eligible:eligible.slice(0,3);
}

/** The shared provider replaces its context snapshot on live-query or civil-day
 * changes. Reuse only that exact object; never persist or cache authority.
 * Returning an immutable projection avoids cross-consumer modification. */
const discoverySnapshots=new WeakMap<HealthInsightContext,readonly FeatureOpportunity[]>();
export function sharedFeatureOpportunities(ctx:HealthInsightContext|null,scope:Scope):readonly FeatureOpportunity[]{
 if(!ctx||!scope.user_id||!scope.person_id||ctx.userId!==scope.user_id||ctx.personId!==scope.person_id)return [];
 const prior=discoverySnapshots.get(ctx);if(prior)return prior;
 const next=Object.freeze(projectFeatureOpportunities(ctx,scope).map(item=>Object.freeze(item)));
 discoverySnapshots.set(ctx,next);return next;
}

// A detail may show its own document even when another consultation is newer.
// Only presentation metadata. Access remains with the protected destination.
type FocusH = {visitId:string;documentId:string;day:string};
function focusedOwnedH<T extends Owned>(rows:readonly T[],id:string,scope:Scope):T|undefined{
 let hit:T|undefined;
 for(const row of rows){
  if(row.id!==id||row.user_id!==scope.user_id||row.person_id!==scope.person_id||row.deleted_at)continue;
  if(hit)return undefined;
  hit=row;
 }
 return hit;
}
export function focusedVisitDocumentH(ctx:HealthInsightContext|null,scope:Scope,focus:FocusH){
 if(!ctx||!validId(scope.user_id)||!validId(scope.person_id)||ctx.userId!==scope.user_id||ctx.personId!==scope.person_id||
    !civil(focus.day)||ctx.hoje!==focus.day||!validId(focus.visitId)||!validId(focus.documentId))return null;
 const visit=focusedOwnedH(ctx.consultas,focus.visitId,scope);
 if(!visit||visit.status!=="realizada"||!civil(visit.data)||visit.data>focus.day||visit.document_id!==focus.documentId)return null;
 const doc=focusedOwnedH(ctx.documentos,focus.documentId,scope);
 if(doc?.category_id!=="saude"||("vault_id" in doc && doc.vault_id))return null;
 try{
  const origin=target("/saude/consultas/detalhes",focus.visitId);
  const raw=target("/saude/documentos/detalhes",focus.documentId);
  const href=withReturnTarget(raw,origin);
  if(href.length>2048||origin.length>2048||raw.length>2048)return null;
  return {href,id:"visit-document",signature:JSON.stringify([scope.user_id,scope.person_id,"visit-document",focus.visitId,focus.documentId,visit.data])};
 }catch{return null;}
}
