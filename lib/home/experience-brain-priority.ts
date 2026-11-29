import {brainV5IsSnoozed,rankBrainV5,type BrainV5Alert} from '@/lib/health-intelligence/brain-v5';

/** Priority is a presentation of active ledger records, not a new alert engine.
 * Preserve every distinct signal and its complete dossier in Brain. */
export function activeHomeBrainPriority(records:readonly BrainV5Alert[],personId:string|null|undefined,now:string){
 if(!personId)return [];
 const candidates=records.filter(x=>x.person_id===personId&&x.state==='active'&&x.feedback!=='dismissed'&&!brainV5IsSnoozed(x,now)&&['critica','importante'].includes(x.snapshot.gravidade_seguranca||''));
 const ranked=rankBrainV5(candidates),seen=new Set<string>();
 return ranked.sort((a,b)=>Number(b.snapshot.gravidade_seguranca==='critica')-Number(a.snapshot.gravidade_seguranca==='critica')).filter(x=>{if(seen.has(x.insight_id))return false;seen.add(x.insight_id);return true;});
}
export function continuityAlreadyPresented(item:{medicamentoId:string;level:string;careStage:string;actionHref:string},alerts:readonly {id:string;kind:string;level:string;href:string}[]){
 // Same clinical entity AND same stock action, never by text, never hide urgent evidence.
 if(item.level==='urgent'||!['stock_review','acquisition_needed','acquisition_planned'].includes(item.careStage))return false;
 try{
  const dest=new URL(item.actionHref,'https://vault.local');
  if(dest.origin!=='https://vault.local')return false;
  return alerts.some(alert=>{
   if(alert.kind!=='estoque'||alert.level==='urgente'||alert.level==='vencido')return false;
   const u=new URL(alert.href,'https://vault.local');
   return u.origin===dest.origin&&u.pathname===dest.pathname&&u.searchParams.get('id')===item.medicamentoId&&dest.searchParams.get('id')===item.medicamentoId&&u.search===dest.search;
  });
 }catch{return false;}
}
