import {validInstant,type Scope} from './center-view';
import {readStockEvidence,type StockEvidence} from './stock-evidence';
import {observedStockContext,observedStockConversion,type ScopedStockRow} from './stock-context';
import {compareStockInstants,decideStockChronology,type CountChronology} from './stock-chronology';
import {comparableDebit} from './stock-evidence';
import type {DoseUnitFields} from './historical-unit';

type NoMovement=Extract<StockEvidence,{state:'not_applied'}>['reason'];
export type StockReviewDose=Partial<DoseUnitFields>&{id?:string;user_id?:string;person_id?:string;medicamento_id?:string;tomado_em?:string|null;ignorado_em?:string|null;quantidade?:number|null;estoque_movimento?:unknown;synced?:boolean};
export type StockReviewStatus='applied'|'covered'|'pending'|'historical'|'unverified_history'|'invalid';
export type StockReviewItem={doseId:string;medicationId:string;actualAt:string;status:StockReviewStatus;reason:NoMovement|'missing_evidence'|'invalid_evidence'|null;label:string;detail:string;sync:'synced'|'pending'|'unknown';comparableQuantity:number|null;stockUnit:string|null};
const descriptions:Record<NoMovement,string>={
 unavailable_basis:'Não foi comprovada a ordem entre a tomada e a contagem.',
 unknown_balance:'Saldo não comprovado ou insuficiente no registro.',
 incompatible_unit:'Unidade da tomada e do estoque não conciliadas.',
 unknown_quantity:'Quantidade efetivamente administrada não informada.',
 unknown_unit:'Unidade efetivamente administrada não informada.',
 explicit_no_adjustment:'Registro explicitamente preservado sem baixa.',
 historical_review:'Registro histórico preservado sem baixa.',
};
/** A read-only projection of factual evidence, never a replay plan or writer.
 * A later verified physical count can explain the CURRENT balance, not rewrite
 * the original no-movement fact or retroactively assign a debit. */
export function classifyStockReview(input:{scope:Scope;record:StockReviewDose;medication?:ScopedStockRow;asOf:string;proof?:CountChronology|null}):StockReviewItem|null {
 const {scope,record:r,medication:m,asOf}=input;
 if(!scope.user_id||!scope.person_id||r.user_id!==scope.user_id||r.person_id!==scope.person_id||!r.id||!r.medicamento_id||!validInstant(r.tomado_em)||r.ignorado_em||!validInstant(asOf)||compareStockInstants(r.tomado_em,asOf)!==null&&compareStockInstants(r.tomado_em,asOf)!>0)return null;
 const base={doseId:r.id,medicationId:r.medicamento_id,actualAt:r.tomado_em,sync:r.synced===true?'synced' as const:r.synced===false?'pending' as const:'unknown' as const,comparableQuantity:null,stockUnit:null};
 const invalid=():StockReviewItem=>({...base,status:'invalid',reason:'invalid_evidence',label:'Evidência inconsistente',detail:'Conferência individual necessária. Nenhuma correção automática.'});
 let evidence:StockEvidence;
 try{evidence=readStockEvidence(r.estoque_movimento)}catch{return invalid();}
 if(evidence.state==='applied'){
  const receipt=evidence.receipt;
  if(receipt.user_id!==scope.user_id||receipt.person_id!==scope.person_id||receipt.medicationId!==r.medicamento_id||receipt.doseId!==r.id||compareStockInstants(receipt.appliedAt,asOf)===1)return invalid();
  return {...base,status:'applied',reason:null,label:'Baixa registrada',detail:'Recibo original preservado.',comparableQuantity:receipt.amount,stockUnit:receipt.unit};
 }
 const reason=evidence.state==='not_applied'?evidence.reason:'missing_evidence';
 if(m?.id===r.medicamento_id&&m.user_id===scope.user_id&&m.person_id===scope.person_id&&input.proof){
  const stock=observedStockContext(m,{...scope,medicationId:r.medicamento_id});
  const order=decideStockChronology(stock,m.updated_at,r.tomado_em,asOf,input.proof);
  if(order==='covered')return {...base,status:'covered',reason,label:'Contagem posterior comprovada',detail:'A contagem física posterior é a autoridade do saldo. Não faça outra baixa para esta tomada.'};
  if(order==='debit'&&evidence.state==='not_applied'&&reason!=='historical_review'&&reason!=='explicit_no_adjustment'){
   const amount=comparableDebit(r.quantidade,r,stock,observedStockConversion(m,stock));
   if(amount!==null)return {...base,status:'pending',reason,label:'Conciliação necessária',detail:'A tomada é posterior à contagem. O recibo original não contém baixa. Confira o saldo físico e a sequência de movimentações; nenhuma baixa será repetida automaticamente.',comparableQuantity:amount,stockUnit:stock.unit};
  }
 }
 if(evidence.state==='unknown')return {...base,status:'unverified_history',reason,label:'Histórico sem recibo de baixa',detail:'Ausência de evidência não significa ausência de consumo. Não reprocessar.'};
 if(reason==='historical_review'||reason==='explicit_no_adjustment')return {...base,status:'historical',reason,label:'Registro sem nova baixa',detail:descriptions[reason]+' Não presumir uma contagem posterior sem recibo.'};
 return {...base,status:'pending',reason,label:'Conciliação necessária',detail:descriptions[reason as NoMovement]};
}
export function summarizeStockReviews(input:{scope:Scope;records:readonly StockReviewDose[];medications:readonly ScopedStockRow[];asOf:string;proofs?:ReadonlyMap<string,CountChronology>}):StockReviewItem[]{
 const meds=new Map<string,ScopedStockRow>();const ambiguous=new Set<string>();for(const m of input.medications){if(!m.id||m.user_id!==input.scope.user_id||m.person_id!==input.scope.person_id)continue;if(meds.has(m.id))ambiguous.add(m.id);meds.set(m.id,m);}
 const seen=new Set<string>();const items:StockReviewItem[]=[];
 for(const r of input.records){if(r.user_id!==input.scope.user_id||r.person_id!==input.scope.person_id||!r.id||!r.medicamento_id)continue;
  if(seen.has(r.id))continue;seen.add(r.id);
  const item=classifyStockReview({scope:input.scope,record:r,medication:ambiguous.has(r.medicamento_id)?undefined:meds.get(r.medicamento_id),asOf:input.asOf,proof:ambiguous.has(r.medicamento_id)?undefined:input.proofs?.get(r.medicamento_id)});
  if(item)items.push(item);
 }
 return items.sort((a,b)=>Date.parse(b.actualAt)-Date.parse(a.actualAt)||a.doseId.localeCompare(b.doseId));
}
export const needsStockReconciliation=(item:StockReviewItem)=>item.status==='pending'||item.status==='invalid';

// Presentation only. Never infer a missing historical cycle from the current one.
export function groupPendingReviews(items:readonly StockReviewItem[]){
 const groups=new Map<string,StockReviewItem[]>();
 for(const item of items){
  if(!needsStockReconciliation(item))continue;
  const key=JSON.stringify([item.medicationId,item.status,item.reason,item.detail]);
  const group=groups.get(key);
  if(group)group.push(item);else groups.set(key,[item]);
 }
 return [...groups].map(([key,records])=>({key,records,first:records[0]}));
}
