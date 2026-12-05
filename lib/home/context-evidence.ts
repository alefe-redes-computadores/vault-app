/** Pure presentation history from existing owner-scoped facts. Never mutates or stores clinical state. */
import type {HealthInsightContext} from "@/lib/health-insights";
import type {BrainV5Alert} from "@/lib/health-intelligence/brain-v5";
import {isPrescriptionOnly} from "@/lib/health-supply/renewal-event";
import {homeShortcutFromHref,type HomeShortcut,type HomeUseFact} from "@/lib/home/context-preferences";

export function homeEvidenceFacts(context:HealthInsightContext|null|undefined,alerts:readonly BrainV5Alert[],userId:string,personId:string,today:string):HomeUseFact[]{
  if(!userId||!personId||context?.userId!==userId||context.personId!==personId)return [];
  const owned=(row:{user_id?:string;person_id?:string})=>row.user_id===userId&&row.person_id===personId;
  const unique=new Map<string,HomeUseFact>();
  const add=(shortcut:HomeShortcut,at:unknown)=>{
    if(typeof at!=="string"||!/^\d{4}-\d{2}-\d{2}(?:$|T)/.test(at)||!Number.isFinite(Date.parse(at))||at.slice(0,10)>today)return;
    unique.set(JSON.stringify([shortcut,at]),{shortcut,at});
  };
  // Use the actual creation of a plan/record, never its future scheduled date.
  for(const row of context.renovacoes.filter(owned))if(row.id){
    if(isPrescriptionOnly(row)){if(row.data)add("prescriptions",row.created_at);}
    else if(row.tipo_aquisicao&&row.data_aquisicao)add("supply",row.created_at);
  }
  for(const row of context.retiradas.filter(owned))if(row.id){
    if(["agendada","realizada","cancelada"].includes(row.status))add("supply",row.created_at);
    if(row.status==="realizada"&&row.realizada_em)add("supply",row.realizada_em);
    for(const change of row.reagendamentos??[])add("supply",change.reagendada_em);
  }
  for(const row of context.medicamentos.filter(owned))if(row.id){
    for(const change of row.historico_dosagens??[])add("routine",change.data_mudanca);
    for(const decision of row.contexto_clinico_m1?.decisoes_d4??[])if(decision.fonte==="relato_usuario")add("routine",decision.registrado_em);
    for(const review of row.contexto_clinico_m1?.revisoes??[])add("routine",review.registrado_em);
  }
  for(const row of context.consultas.filter(owned))if(row.id&&row.status==="realizada")add("consultations",row.data);
  // useBrainV5Pulse supplies the authenticated account's ledger. Never count a signal
  // closing because its producer stopped reporting it as a confirmed user resolution.
  for(const row of alerts)if(row.person_id===personId&&row.snapshot?.link){
    // Ledger snapshots do not carry a Home shortcut enum. Ambiguous links are not usage evidence.
    const key=homeShortcutFromHref(row.snapshot.link);
    if(!key)continue;
    if(row.state==="resolved"&&row.closure_reason==="user_marked")add(key,row.resolved_at);
    else if(row.snoozed_until&&row.state!=="resolved")add(key,row.state_updated_at);
  }
  return [...unique.values()].sort((a,b)=>a.at.localeCompare(b.at)||a.shortcut.localeCompare(b.shortcut));
}
