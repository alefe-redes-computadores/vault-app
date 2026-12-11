import {safeReturnTarget,withReturnTarget} from "@/lib/navigation/return-context";
export type AcquisitionStockReviewMode="added"|"counted";
export function acquisitionResultHref(input:{acquisitionId:string;origin:string;stockMode?:AcquisitionStockReviewMode}):string {
 const params=new URLSearchParams({id:input.acquisitionId,receipt_result:"1",receipt_origin:safeReturnTarget(input.origin,"/saude/renovacao")});
 if(input.stockMode)params.set("stock_review",input.stockMode);
 return "/saude/renovacao/detalhes?"+params.toString();
}
export function acquisitionAppearanceHref(input:{medicationId:string;acquisitionId:string;origin:string;stockMode?:AcquisitionStockReviewMode}):string {
 return withReturnTarget("/saude/medicamentos/editar?"+new URLSearchParams({id:input.medicationId,intent:"posologia",acquisition_id:input.acquisitionId}).toString(),acquisitionResultHref(input));
}
/** ST03 is a read-only arithmetic preview, not a counted physical stock,
 * canonical write receipt or remote ACK. Unknown inputs remain unknown. */
export function acquisitionStockPreview(input:{registered:number|null;received:number|undefined;mode:"add"|"counted";initial:string;counted:string;unitKnown:boolean}){
 const nonnegative=(value:string)=>{const raw=value.trim().replace(",",".");if(!raw)return null;const n=Number(raw);return Number.isFinite(n)&&n>=0?n:null};
 const received=typeof input.received==="number"&&Number.isFinite(input.received)&&input.received>0?input.received:null;
 const registered=typeof input.registered==="number"&&Number.isFinite(input.registered)?input.registered:null;
 const initial=registered===null?nonnegative(input.initial):null;
 const counted=input.mode==="counted"?nonnegative(input.counted):null;
 const base=registered??initial;
 const expected=!input.unitKnown||received===null?null:input.mode==="counted"?counted:base!==null&&base>=0&&Number.isFinite(base+received)?base+received:null;
 return {registered,received,initial,counted,expected};
}
