import { producerEvidenceIdentity, readProducerEvidence } from "./brain-provenance";
import { healthPriorityPresentation } from "./priority";
import type { HealthInsight } from "@/lib/health-insights";
import { brainMeaningfulEvidence, brainSignalSemantics, type BrainActionability, type BrainDecisionLane, type BrainDomain, type BrainEvidenceQuality, type BrainPriorityFactors } from "./brain-next";

export type BrainV5State = "active"|"acknowledged"|"monitoring"|"resolved";
export type BrainV5Feedback = "useful"|"already_knew"|"not_relevant"|"review_later"|"dismissed";
export type BrainV5Family = "now"|"medication"|"interaction"|"pattern"|"data_quality"|"other";

export type BrainV5Alert = {
  key:string; person_id:string; insight_id:string; family:BrainV5Family;
  state:BrainV5State; state_updated_at?:string; feedback?:BrainV5Feedback; feedback_updated_at?:string; feedback_reset_at?:string;
  first_detected_at:string; last_detected_at:string; last_seen_at?:string; resolved_at?:string;
  /** Reason for closing a Brain signal, never a clinical outcome. */
  closure_reason?: "not_reported" | "user_marked" | "dose_episode_not_reported";
  /** User-selected date to bring this journey back to the decision surface. */
  snoozed_until?:string;
  reviewed_at?:string;
  episode_started_at?:string;
  episode_initial_snapshot?:BrainV5Alert["snapshot"];
  previous_episodes?:BrainV5Episode[];
  /** Material revisions captured after the initial snapshot; absent for legacy history. */
  episode_material_changes?:BrainV5MaterialChange[];
  occurrences:number; episode:number; severity_rank:number; material_fingerprint:string;
  schema_version?: 1; lane?: BrainDecisionLane; domain?: BrainDomain;
  actionability?: BrainActionability; evidence_quality?: BrainEvidenceQuality;
  priority_factors?: BrainPriorityFactors;
  snapshot:{
    kind:string; categoria:string; titulo:string; mensagem:string; urgencia:string;
    confianca:string; amostra:number; periodo_dias?:number; link?:string; evidencias:string[];
    fontes_internas:string[]; fontes_externas:Array<{titulo:string;autoridade:string;url:string;revisadoEm:string}>;
    comparacao?:HealthInsight["comparacao"]; cobertura_dias?:HealthInsight["coberturaDias"];
    acao_segura?:string; limitacao_seguranca?:string; gravidade_seguranca?:string;
    entidade_tipo?:string; entidade_id?:string; entidade_ids?:string[];
    relacoes_contextuais?:Array<{tipo:string;id:string}>;
    proveniencia?:HealthInsight["proveniencia"];
  };
};

export type BrainV5MaterialChange = {
  at: string;
  fingerprint: string;
  snapshot: BrainV5Alert["snapshot"];
};

export type BrainV5Episode = {
  episode: number;
  started_at?: string;
  closed_at: string;
  reason?: BrainV5Alert["closure_reason"];
  initial_snapshot?: BrainV5Alert["snapshot"];
  final_snapshot: BrainV5Alert["snapshot"];
  material_changes?: BrainV5MaterialChange[];
};

/** A review applies to the observed revision, not just to recurring material
 * content. A -> B -> A inside an episode must not accept an old A action. */
export function brainV5ReviewVersion(row: Pick<BrainV5Alert, "material_fingerprint" | "last_detected_at" | "occurrences">): string {
  return JSON.stringify([row.material_fingerprint, row.last_detected_at, row.occurrences || 1]);
}
export function recordBrainV5Review(rows: BrainV5Alert[], personId: string, key: string, episode: number, version: string, at: string) {
  return rows.map(row => row.person_id === personId && row.key === key &&
    row.episode === episode && brainV5ReviewVersion(row) === version &&
    row.state !== "resolved" && !row.reviewed_at ? {...row, reviewed_at: at} : row);
}

export type BrainV5Journey = {
  key:string; label:string; primary:BrainV5Alert; supporting:BrainV5Alert[];
  total:number; lane:BrainDecisionLane; requires_attention:boolean;
};

const norm=(v:unknown)=>String(v??"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/\s+/g," ").trim();
const sev:Record<string,number>={critica:500,importante:400,alta:350,atencao:300,media:200,baixa:100,informativa:50,nenhuma:0};
export function brainV5Key(personId:string,i:HealthInsight){return [personId,i.kind,i.categoria,i.entidadeTipo||"health",i.entidadeId||i.entidadeIds?.[0]||"global",norm(i.id)].join(":");}
export function brainV5Family(i:HealthInsight):BrainV5Family{
  const t=norm([i.categoria,i.titulo,i.mensagem,i.gravidadeSeguranca].join(" "));
  if(i.kind==="data_quality"||i.categoria==="dados") return "data_quality";
  if(/interacao|seroton|sobreposi|combinacao|depressores/.test(t)) return "interaction";
  if(i.kind==="pattern"||/padrao|recorr|tendencia|mudanca|interrupcao|descontinuacao|abstinencia|tolerancia|dependencia/.test(t)) return "pattern";
  if(/medic|dose|sos|estoque|receita|renov|aquis|retirada/.test(t)) return "medication";
  if(i.urgencia==="alta"||i.gravidadeSeguranca==="critica"||i.gravidadeSeguranca==="importante") return "now";
  return "other";
}
export function brainV5Severity(i:HealthInsight){return (sev[i.gravidadeSeguranca||""]||0)+(sev[i.urgencia]||0)+(i.confianca==="alta"?30:i.confianca==="media"?20:10)+Math.min(30,i.amostra||0);}
const snap=(i:HealthInsight):BrainV5Alert["snapshot"]=>{const meaningful=brainMeaningfulEvidence(i);return {kind:i.kind,categoria:i.categoria,titulo:i.titulo,mensagem:i.mensagem,urgencia:i.urgencia,confianca:i.confianca,amostra:i.amostra||0,periodo_dias:i.periodoDias,link:i.link,evidencias:meaningful.evidence,fontes_internas:meaningful.sources,fontes_externas:i.fontesExternas||[],acao_segura:i.acaoSegura,limitacao_seguranca:i.limitacaoSeguranca,gravidade_seguranca:i.gravidadeSeguranca,comparacao:i.comparacao,cobertura_dias:i.coberturaDias,entidade_tipo:i.entidadeTipo,entidade_id:i.entidadeId,entidade_ids:i.entidadeIds,relacoes_contextuais:i.relacoesContextuais,...(i.proveniencia?.length ? {proveniencia:i.proveniencia} : {})};};
// V122: evidence order and duplicate lines are not a new analysis.
const canonicalStrings=(values:string[]=[])=>[...new Set(values.map(norm))].sort();
const legacyFingerprint=(i:HealthInsight)=>norm(JSON.stringify([i.kind,i.categoria,i.titulo,i.mensagem,i.urgencia,i.confianca,i.amostra||0,i.gravidadeSeguranca,canonicalStrings(i.evidencias),canonicalStrings(i.entidadeIds),i.entidadeId||""]));
const canonicalExact=(values: readonly string[]=[])=>[...new Set(values)].sort();
/** Structured evidence can change independently of the descriptive text.
 * Typed identifiers are case-sensitive and never normalized as display text. */
function materialDetails(s:BrainV5Alert["snapshot"]):unknown {
  return stableSnapshot({
    period:s.periodo_dias,comparison:s.comparacao,coverage:s.cobertura_dias,
    link:s.link,action:s.acao_segura,limitation:s.limitacao_seguranca,
    entityType:s.entidade_tipo,entityId:s.entidade_id,entityIds:canonicalExact(s.entidade_ids),
    relations:canonicalExact((s.relacoes_contextuais??[]).map(r=>JSON.stringify([r.tipo,r.id]))),
    internal:canonicalStrings(s.fontes_internas),
    external:canonicalExact((s.fontes_externas??[]).map(r=>JSON.stringify(stableSnapshot(r)))),
    producer:producerEvidenceIdentity(s.proveniencia),
  });
}
const fingerprint=(i:HealthInsight,s:BrainV5Alert["snapshot"])=>JSON.stringify([legacyFingerprint(i),materialDetails(s)]);
function previousFingerprint(x:BrainV5Alert){
  try { const fields:unknown[]=JSON.parse(x.material_fingerprint); if(!Array.isArray(fields)||fields.length!==11)return x.material_fingerprint;
    for(const index of [8,9]) { const values=fields[index]; if(!Array.isArray(values)||values.some(v=>typeof v!=="string"))return x.material_fingerprint; fields[index]=canonicalStrings(values); }
    // Upgrade the old representation using the saved snapshot; migration
    // itself is not a new observation and must not invalidate a valid review.
    return JSON.stringify([norm(JSON.stringify(fields)),materialDetails(x.snapshot)]);
  } catch { return x.material_fingerprint; }
}
/** Exact current evaluated snapshot; a stable identity alone does not prove the
 * persisted material was re-evaluated. Absence or a stale snapshot yields false. */
function stableSnapshot(value:unknown):unknown {
  if(Array.isArray(value))return value.map(stableSnapshot);
  if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>[k,stableSnapshot(v)]));
  return value;
}
export function brainV5MatchesCurrentEvaluation(alert:BrainV5Alert,insight:HealthInsight):boolean {
  return alert.state!=="resolved"&&brainV5Key(alert.person_id,insight)===alert.key&&JSON.stringify(stableSnapshot(alert.snapshot))===JSON.stringify(stableSnapshot(snap(insight)));
}
export function reconcileBrainV5(personId:string,current:HealthInsight[],previous:BrainV5Alert[],now=new Date().toISOString(), options: { complete?: boolean; unknownStockIds?: ReadonlySet<string> } = {}){
  const foreign=previous.filter(x=>x.person_id!==personId), map=new Map(previous.filter(x=>x.person_id===personId).map(x=>[x.key,x])), active=new Set<string>();
  for(const i of current){
    const key=brainV5Key(personId,i), old=map.get(key), semantics=brainSignalSemantics(i), rank=semantics.factors.total, snapshot=snap(i), fp=fingerprint(i,snapshot); active.add(key);
    const material=!old||previousFingerprint(old)!==fp, resurfaced=old?.state==="resolved", escalated=!!old&&((sev[i.gravidadeSeguranca||"informativa"]||0)>(sev[old.snapshot.gravidade_seguranca||"informativa"]||0)||(sev[i.urgencia]||0)>(sev[old.snapshot.urgencia]||0));
    const snoozeExpired=Boolean(old?.snoozed_until&&old.snoozed_until<=now);
    // BR03: only a fresh evaluation can repair a suppressed *current*
    // condition. Historical records not reported in this evaluation are untouched.
    const protectedCurrent=semantics.lane==="now"||["critica","importante","atencao"].includes(i.gravidadeSeguranca??"");
    const suppressed=Boolean(old&&protectedCurrent&&(old.state==="acknowledged"||old.state==="monitoring"||old.snoozed_until||old.feedback==="dismissed"||old.feedback==="review_later"));
    const wake=resurfaced||escalated||snoozeExpired||suppressed;
    const previousEpisodes = resurfaced && old.resolved_at && old.closure_reason !== "user_marked"
      ? [...(old.previous_episodes ?? []).filter(item=>item.episode !== (old.episode || 1)), {
          episode: old.episode || 1,
          started_at: old.episode_started_at ?? ((old.episode || 1) === 1 ? old.first_detected_at : undefined),
          closed_at: old.resolved_at,
          reason: old.closure_reason,
          initial_snapshot: old.episode_initial_snapshot,
          final_snapshot: old.snapshot,
          ...(old.episode_material_changes?.length ? {material_changes:old.episode_material_changes} : {}),
        }]
      : old?.previous_episodes;
    const materialChanges = !old || resurfaced ? undefined : material
      ? [...(old.episode_material_changes ?? []), {at:now,fingerprint:fp,snapshot}]
      : old.episode_material_changes;
    map.set(key,{key,previous_episodes:previousEpisodes,
      ...(materialChanges?.length ? {episode_material_changes:materialChanges} : {}),
      episode_started_at:!old||resurfaced?now:old.episode_started_at,
      episode_initial_snapshot:!old||resurfaced?snapshot:old.episode_initial_snapshot,
      reviewed_at:material||resurfaced?undefined:old?.reviewed_at,person_id:personId,insight_id:i.id,family:brainV5Family(i),schema_version:1,lane:semantics.lane,domain:semantics.domain,actionability:semantics.actionability,evidence_quality:semantics.evidenceQuality,priority_factors:semantics.factors,state:wake?"active":old?.state||"active",state_updated_at:!old||wake?now:old.state_updated_at,feedback:((resurfaced||escalated)&&old?.feedback==="dismissed")||(suppressed&&["dismissed","review_later"].includes(old?.feedback??""))?undefined:old?.feedback,feedback_reset_at:((resurfaced||escalated)&&old?.feedback==="dismissed")||(suppressed&&["dismissed","review_later"].includes(old?.feedback??""))?now:old?.feedback_reset_at,feedback_updated_at:((resurfaced||escalated)&&old?.feedback==="dismissed")||(suppressed&&["dismissed","review_later"].includes(old?.feedback??""))?undefined:old?.feedback_updated_at,first_detected_at:old?.first_detected_at||now,last_detected_at:material||resurfaced?now:old?.last_detected_at||now,last_seen_at:resurfaced?undefined:old?.last_seen_at,resolved_at:resurfaced||escalated?undefined:old?.resolved_at,...(!resurfaced&&!escalated&&old?.state==="resolved"&&old.closure_reason?{closure_reason:old.closure_reason}:{}),snoozed_until:wake?undefined:old?.snoozed_until,occurrences:old?(material||resurfaced?(old.occurrences||1)+1:(old.occurrences||1)):1,episode:old?(resurfaced?(old.episode||1)+1:(old.episode||1)):1,severity_rank:rank,material_fingerprint:fp,snapshot});
  }
  for(const [key,x] of map) if(options.complete !== false && !active.has(key)&&x.state!=="resolved" && !(x.snapshot.categoria==="estoque" && x.snapshot.entidade_tipo==="medicamento" && options.unknownStockIds?.has(x.snapshot.entidade_id ?? ""))) map.set(key,{...x,state:"resolved",state_updated_at:now,resolved_at:now,closure_reason:x.insight_id.startsWith("quantidade-confirmada-")?"dose_episode_not_reported":"not_reported"});
  // Retention applies to resolved history; an old active alert must not disappear.
  const owned = [...map.values()].sort((a,b)=>b.last_detected_at.localeCompare(a.last_detected_at));
  const open = owned.filter(x=>x.state!=="resolved");
  // M95: confirmed quantity episodes remain audit evidence even after the 7-day alert window.
  // Other resolved Brain history retains its existing 1200-record budget.
  const historicalDoseEpisodes = owned.filter(x=>x.state==="resolved" && x.insight_id.startsWith("quantidade-confirmada-"));
  const history = owned.filter(x=>x.state==="resolved" && !x.insight_id.startsWith("quantidade-confirmada-")).slice(0, Math.max(0, 1200-open.length));
  return [...foreign, ...open, ...historicalDoseEpisodes, ...history];
}
function alertInsight(x: BrainV5Alert): HealthInsight { return { id:x.insight_id,kind:x.snapshot.kind as HealthInsight["kind"],categoria:x.snapshot.categoria as HealthInsight["categoria"],titulo:x.snapshot.titulo,mensagem:x.snapshot.mensagem,urgencia:x.snapshot.urgencia as HealthInsight["urgencia"],confianca:x.snapshot.confianca as HealthInsight["confianca"],amostra:x.snapshot.amostra,periodoDias:x.snapshot.periodo_dias,link:x.snapshot.link,evidencias:x.snapshot.evidencias,fontesInternas:x.snapshot.fontes_internas,acaoSegura:x.snapshot.acao_segura,limitacaoSeguranca:x.snapshot.limitacao_seguranca,gravidadeSeguranca:x.snapshot.gravidade_seguranca as HealthInsight["gravidadeSeguranca"],comparacao:x.snapshot.comparacao,coberturaDias:x.snapshot.cobertura_dias}; }
export function brainV5Lane(x: BrainV5Alert): BrainDecisionLane { return x.lane ?? brainSignalSemantics(alertInsight(x)).lane; }
const feedbackPriority:Record<string,number>={useful:20,already_knew:-40,not_relevant:-180,review_later:-120,dismissed:-1000};
const statePriority:Record<BrainV5State,number>={active:3,monitoring:2,acknowledged:1,resolved:0};
export function brainV5PriorityScore(x:BrainV5Alert){
  const factors=x.priority_factors?.total??x.severity_rank??brainSignalSemantics(alertInsight(x)).factors.total;
  return factors+(brainV5ProtectsCondition(x)?0:(feedbackPriority[x.feedback||""]||0))+Math.min(30,Math.max(0,(x.episode||1)-1)*10);
}
export function brainV5PriorityReason(x:BrainV5Alert){
  const lane={now:"ação prioritária",next:"próxima ação",follow_up:"acompanhamento",review_data:"qualidade dos dados"}[brainV5Lane(x)];
  const quality={strong:"evidência forte",moderate:"evidência moderada",limited:"evidência limitada"}[x.evidence_quality??"limited"];
  const memory=x.state!=="resolved"&&brainV5ProtectsCondition(x)?"condição em acompanhamento":brainV5IsSnoozed(x)?`adiado até ${formatSnoozeDate(x.snoozed_until!)}`:x.state==="monitoring"||x.feedback==="review_later"?"adiado por você":x.state==="acknowledged"?"revisão registrada":"observação disponível";
  return `${lane} · ${quality} · ${memory}`;
}
export function brainV5IsSnoozed(x:BrainV5Alert,now=new Date().toISOString()){return Boolean(!brainV5ProtectsCondition(x)&&x.snoozed_until&&x.snoozed_until>now);}
export function formatSnoozeDate(iso:string){const date=new Date(iso);return Number.isFinite(date.getTime())?date.toLocaleDateString("pt-BR",{day:"2-digit",month:"2-digit"}):"data escolhida";}
export function rankBrainV5(items:BrainV5Alert[]){
  const lp:Record<BrainDecisionLane,number>={now:4,next:3,follow_up:2,review_data:1};
  // Compute each existing rank once per input, rather than rebuilding
  // semantic factors repeatedly inside the sorting comparator.
  return items.map(item=>({item,lane:lp[brainV5Lane(item)],state:item.state!=="resolved"&&brainV5ProtectsCondition(item)?statePriority.active:statePriority[item.state],score:brainV5PriorityScore(item)}))
    .sort((a,b)=>b.lane-a.lane||b.state-a.state||b.score-a.score||b.item.last_detected_at.localeCompare(a.item.last_detected_at)||a.item.key.localeCompare(b.item.key))
    .map(x=>x.item);
}
export function brainV5JourneyKey(item:BrainV5Alert){
  const snapshot = item.snapshot;
  // CE13: group only V52 co-occurrences sharing the same explicitly linked stimulant dose set.
  if(item.insight_id?.startsWith("v52-estimulante-sedativo-")&&snapshot.entidade_id){
    const refs=readProducerEvidence(snapshot.proveniencia).filter(e=>e.version===1&&e.producer==="brain-v52-context").flatMap(e=>e.refs.filter(ref=>ref.kind==="dose_log").map(ref=>ref.id));
    const linked=[...new Set((snapshot.relacoes_contextuais??[]).filter(link=>link.tipo==="dose_log"&&refs.includes(link.id)).map(link=>link.id))].sort();
    if(linked.length)return "v52-cooccurrence:"+JSON.stringify([snapshot.entidade_id,...linked]);
  }
  const type = snapshot.entidade_tipo?.trim();
  const primary = [...new Set([snapshot.entidade_id, ...(snapshot.entidade_ids ?? [])]
    .filter((id): id is string => typeof id === "string" && Boolean(id.trim())))].sort();
  if (type && primary.length === 1) return `${type}:${primary[0]}`;
  if (type && primary.length > 1) return `entities:${JSON.stringify([type, ...primary])}`;
  // A related entity provides a journey only when the producer supplied one unambiguous typed link.
  const links = new Set((snapshot.relacoes_contextuais ?? [])
    .filter(link => link?.tipo?.trim() && link.id?.trim())
    .map(link => `${link.tipo}:${link.id}`));
  if (links.size === 1) return [...links][0];
  return `signal:${item.key}`;
}
export function brainV5Journeys(items:readonly BrainV5Alert[]):BrainV5Journey[]{
  const groups=new Map<string,BrainV5Alert[]>();
  for(const item of items)if(item.state!=="resolved"){
    const key=brainV5JourneyKey(item), bucket=groups.get(key);
    if(bucket)bucket.push(item);else groups.set(key,[item]);
  }
  const journeys=[...groups].map(([key,signals])=>{
    const ranked=rankBrainV5(signals);
    // A deferred optional observation cannot become the sole projection of
    // a journey that also contains an open protected condition.
    const protectedPrimary=ranked.find(brainV5ProtectsCondition);
    const primary=protectedPrimary??ranked[0];
    return {key,label:primary.snapshot.titulo,primary,supporting:ranked.filter(item=>item!==primary),total:ranked.length,lane:brainV5Lane(primary),requires_attention:!!protectedPrimary};
  });
  const order=new Map(rankBrainV5(journeys.map(j=>j.primary)).map((item,index)=>[item,index]));
  return journeys.sort((a,b)=>order.get(a.primary)!-order.get(b.primary)!||a.key.localeCompare(b.key));
}
/** Derived only from an immutable, already scoped provider snapshot.
 * An earlier or foreign snapshot is never authority for a new records array.
 * No persistence, writer permission or time-sensitive result is cached. */
export type BrainV5Grouping = Readonly<{records:readonly BrainV5Alert[];journeys:BrainV5Journey[]}>;
export function groupBrainV5Snapshot(records:readonly BrainV5Alert[]):BrainV5Grouping{
  return {records,journeys:brainV5Journeys(records)};
}
export function resolveBrainV5Journeys(records:readonly BrainV5Alert[],grouped?:BrainV5Grouping):BrainV5Journey[]{
  return grouped?.records===records ? grouped.journeys : brainV5Journeys(records);
}
export function brainV5DecisionBrief(items:BrainV5Alert[],grouped?:BrainV5Grouping){
  const journeys=resolveBrainV5Journeys(items,grouped);
  const open=journeys.map(x=>x.primary).filter(x=>!brainV5IsSnoozed(x));
  const lanes:Record<BrainDecisionLane,number>={now:0,next:0,follow_up:0,review_data:0};
  for(const item of open)lanes[brainV5Lane(item)]++;
  // Legacy ledgers used monitoring/review_later without a date. Preserve that
  // memory while newer entries carry an explicit return deadline.
  const deferred=journeys.filter(x=>!brainV5ProtectsCondition(x.primary)&&(brainV5IsSnoozed(x.primary)||x.primary.state==="monitoring"||x.primary.feedback==="review_later")).length;
  const headline=lanes.now?`${lanes.now} ${lanes.now===1?"sinal":"sinais"} para revisar agora`:lanes.next?`${lanes.next} ${lanes.next===1?"próxima ação organizada":"próximas ações organizadas"}`:open.length?"Acompanhamento sem urgência comprovada":"Nenhuma ação aberta";
  const details=[lanes.next?`${lanes.next} nos próximos dias`:"",deferred?`${deferred} ${deferred===1?"adiado":"adiados"} por você`:"",lanes.review_data?`${lanes.review_data} ${lanes.review_data===1?"pede":"pedem"} mais dados`:""].filter(Boolean);
  const supporting=journeys.reduce((sum,item)=>sum+item.supporting.length,0);
  if(supporting)details.push(`${supporting} ${supporting===1?"sinal relacionado agrupado":"sinais relacionados agrupados"}`);
  return {headline,summary:details.join(" · ")||"O histórico permanece acompanhado.",primary:open[0]??null,lanes,deferred,total:open.length,signals:open.length+supporting,supporting};
}
export function brainV5Counters(items:BrainV5Alert[]){const a=items.filter(x=>x.state!=="resolved"),visible=a.filter(x=>!brainV5IsSnoozed(x));return {active:visible.length,new:visible.filter(x=>!x.last_seen_at).length,monitoring:a.filter(x=>x.state==="monitoring"&&!brainV5ProtectsCondition(x)).length,snoozed:a.filter(x=>brainV5IsSnoozed(x)).length,resolved:items.filter(x=>x.state==="resolved").length,attention:visible.filter(brainV5ProtectsCondition).length};}

// A cor usa gravidade explícita; confiança/amostra nunca pintam o cartão de vermelho.
export function brainV5Presentation(x: BrainV5Alert) {
  return healthPriorityPresentation(alertInsight(x));
}
export function brainV5RequiresAttention(x: BrainV5Alert) {
  return brainV5Lane(x) === "now" || (brainV5Lane(x) === "next" && ["critica","importante","atencao"].includes(x.snapshot.gravidade_seguranca||""));
}

/** BR03 is a lifecycle protection, not a new clinical classification.
 * Operational priority and clinically meaningful safety signals cannot be
 * dismissed/closed by generic communication actions. */
export function brainV5ProtectsCondition(x:BrainV5Alert):boolean {
 return brainV5RequiresAttention(x)||["critica","importante","atencao"].includes(x.snapshot.gravidade_seguranca??"");
}
export function brainV5AllowsUserLifecyclePatch(x:BrainV5Alert,patch:Partial<Pick<BrainV5Alert,"state"|"feedback"|"snoozed_until"|"closure_reason">>):boolean{
 if(!brainV5ProtectsCondition(x))return true;
 // Keep reading metadata separate; only the evaluator may close/reopen a protected condition.
 return patch.state===undefined&&patch.feedback===undefined&&patch.snoozed_until===undefined&&patch.closure_reason===undefined;
}

/** BR04: the overview is a read-only projection of the shared ledger.
 * An exact person fence is repeated here; account ownership is supplied by
 * the shared provider. Reading, legacy deferral and feedback never remove a
 * protected open condition. No claim that a ledger snapshot is a fresh exam. */
export function brainAttentionOverview(records:readonly BrainV5Alert[],personId:string|null|undefined){
 if(!personId)return [];
 const severity=(row:BrainV5Alert)=>row.snapshot.gravidade_seguranca==="critica"?3:row.snapshot.gravidade_seguranca==="importante"?2:row.snapshot.gravidade_seguranca==="atencao"?1:0;
 return rankBrainV5(records.filter(row=>row.person_id===personId&&row.state!=="resolved"&&brainV5ProtectsCondition(row))).sort((a,b)=>severity(b)-severity(a));
}
export function brainExactAnalysisHref(row:BrainV5Alert){
 return "/inteligencia/alertas?"+new URLSearchParams({insight:row.insight_id,alert_key:row.key,episode:String(row.episode||1)}).toString();
}
