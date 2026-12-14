import {safeReturnTarget,withReturnTarget} from "@/lib/navigation/return-context";
import {declaredMedicationManufacturerV26} from "@/lib/clinical/episode-m1";
import type {Medicamento,Renovacao} from "@/lib/types";
import {isRecordedManufacturerAcquisition} from "./manufacturer-continuity";
import {readManufacturerMetadata} from "./manufacturer-experience";
import {manufacturerComparisonKeyM129,recognizedManufacturerM129} from "./manufacturer-catalog-m129";
export type AcquisitionStockReviewMode="added"|"counted";
export function acquisitionResultHref(input:{acquisitionId:string;origin:string;stockMode?:AcquisitionStockReviewMode;manufacturerReview?:boolean}):string {
 const params=new URLSearchParams({id:input.acquisitionId,receipt_result:"1",receipt_origin:safeReturnTarget(input.origin,"/saude/renovacao")});
 if(input.stockMode)params.set("stock_review",input.stockMode);
 if(input.manufacturerReview)params.set("manufacturer_review","1");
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

/** AQ03: only explicit appearance edits may leave this continuation.
 * Form defaults are not new facts and must not be written if untouched. */
type AppearanceMedication=Pick<Medicamento,"formato"|"cores"|"laboratorio_etiqueta"|"contexto_clinico_m1">;
export type AcquisitionAppearanceDraft={format:string;colors:readonly string[];label:string};
export function acquisitionAppearanceDraft(med:AppearanceMedication):AcquisitionAppearanceDraft{
 return {format:med.formato||"comprimido",colors:med.cores?.length?[...med.cores]:["#FFFFFF"],label:declaredMedicationManufacturerV26(med)||""};
}
const sameColors=(a:readonly string[],b:readonly string[])=>a.length===b.length&&a.every((x,i)=>x===b[i]);
export function acquisitionAppearancePatch(base:AcquisitionAppearanceDraft,draft:AcquisitionAppearanceDraft,latest:AppearanceMedication){
 const current=acquisitionAppearanceDraft(latest),label=draft.label.trim().replace(/\s+/g," ");
 const formatChanged=draft.format!==base.format,colorsChanged=!sameColors(draft.colors,base.colors),labelChanged=label!==base.label.trim().replace(/\s+/g," ");
 if((formatChanged||colorsChanged)&&(current.format!==base.format||!sameColors(current.colors,base.colors))||labelChanged&&current.label!==base.label)throw Error("A aparência mudou desde a abertura. Confira novamente antes de salvar.");
 if((formatChanged||colorsChanged)&&(!draft.format.trim()||draft.colors.length>(draft.format==="capsula"?2:1)||draft.colors.some(c=>!/^#[0-9a-fA-F]{6}$/.test(c))))throw Error("Confira o formato e as cores da aparência.");
 if(labelChanged&&label.length>120)throw Error("Confira o nome da etiqueta visual.");
 return {...(formatChanged?{formato:draft.format}:{}),...(colorsChanged?{cores:[...draft.colors]}:{}),...(labelChanged?{laboratorio_etiqueta:label||null}:{})};
}
export function acquisitionAppearanceReadback(med:AppearanceMedication,patch:ReturnType<typeof acquisitionAppearancePatch>){
 return (patch.formato===undefined||med.formato===patch.formato)&&(patch.cores===undefined||sameColors(med.cores??[],patch.cores))&&(patch.laboratorio_etiqueta===undefined||declaredMedicationManufacturerV26(med)===patch.laboratorio_etiqueta);
}

type ReceiptLogistics=Pick<Renovacao,"farmacia_id"|"local_id"|"hospital_id"|"medico_id"|"document_id"|"preco"|"lote"|"validade_produto"|"anexo_url"|"data_proxima_retirada"|"data_retorno_sus"|"exige_nova_receita">;
/** The repository may idempotently return an existing linked receipt. Verify
 * the actual persisted event before announcing a receipt or routing its editor. */
export function acquisitionReceiptReadback(row:Renovacao|undefined,input:{id:string;userId:string;personId:string;medicationId:string;date:string;quantity:number|undefined;kind:string;manufacturer:string;manufacturerId?:string;today:string;logistics?:Partial<ReceiptLogistics>}){
 if(!row||row.id!==input.id||row.user_id!==input.userId||row.person_id!==input.personId||row.medicamento_id!==input.medicationId||row.data_aquisicao!==input.date||row.quantidade!==input.quantity||row.tipo_aquisicao!==input.kind||!isRecordedManufacturerAcquisition(row,input.today))return {verified:false,manufacturerMatches:false};
 if(input.logistics&&Object.entries(input.logistics).some(([key,value])=>{
  const normalize=(v:unknown)=>typeof v==="string"?v.trim()||null:v??(key==="exige_nova_receita"?false:null);
  return normalize(row[key as keyof ReceiptLogistics])!==normalize(value);
 }))return {verified:false,manufacturerMatches:false};
 const actual=readManufacturerMetadata(row.observacoes);
 const sameName=manufacturerComparisonKeyM129(actual.manufacturer)===manufacturerComparisonKeyM129(input.manufacturer);
 const sameIdentity=!input.manufacturer.trim()||!!recognizedManufacturerM129(input.manufacturer)||!input.manufacturerId||actual.manufacturerId===input.manufacturerId;
 return {verified:true,manufacturerMatches:sameName&&sameIdentity};
}
