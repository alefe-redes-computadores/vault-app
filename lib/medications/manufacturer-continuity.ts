import {declaredMedicationManufacturerV26} from "@/lib/clinical/episode-m1";
import type {Medicamento,Renovacao} from "@/lib/types";
import {ownedMedicationRenewals} from "@/lib/health-intelligence/medication-owner-events";
import {isPrescriptionOnly,isFutureAcquisition,renewalEventDate} from "@/lib/health-supply/renewal-event";
import {readManufacturerMetadata} from "./manufacturer-experience";
import {manufacturerComparisonKeyM129,manufacturerKeyM129,recognizedManufacturerM129} from "./manufacturer-catalog-m129";
/** Read-only manufacturer projection. Acquisition, label, catalog and use are
 * independent authorities. Never infer the physical origin of a dose. */
export function projectManufacturerContinuity(med:Pick<Medicamento,"id"|"user_id"|"person_id"|"laboratorio_etiqueta"|"contexto_clinico_m1">,rows:readonly Renovacao[],todayISO:string,catalog?:string|null){
 const acquisitions=ownedMedicationRenewals(rows,med).filter(row=>row.id&&!isPrescriptionOnly(row)&&!isFutureAcquisition(row,todayISO)).sort((a,b)=>renewalEventDate(b).localeCompare(renewalEventDate(a))||String(b.created_at||"").localeCompare(String(a.created_at||""))||String(b.id).localeCompare(String(a.id)));
 const latestAcquisition=acquisitions[0]??null,latestManufacturer=readManufacturerMetadata(latestAcquisition?.observacoes).manufacturer??null;
 const label=declaredMedicationManufacturerV26(med);
 const compactLabel=latestAcquisition?latestManufacturer:label;
 const summary=latestAcquisition?`Últ. aquisição: ${latestManufacturer||"não informado"}`:label?`Etiqueta: ${label}`:null;
 return {acquisitions,manufacturerHistory:groupRecordedManufacturerAcquisitions(acquisitions,todayISO),latestAcquisition,latestManufacturer,label,compactLabel,catalog:catalog?.trim()||null,summary,
  differs:!!(label&&latestManufacturer&&manufacturerComparisonKeyM129(label)!==manufacturerComparisonKeyM129(latestManufacturer)),
  description:`Etiqueta declarada: ${label||"não informada"} · Última aquisição: ${latestAcquisition?latestManufacturer||"fabricante não informado":"não registrada"} · Aquisição não confirma início de uso.`};
}

// LAB02/AQ02: a historical choice is an actual, dated, scoped acquisition,
// never a catalog guess, document, future plan or another medication.
export function isRecordedManufacturerAcquisition(row:Renovacao,todayISO:string):boolean {
 const day=row.data_aquisicao?.trim();
 return !!(row.id&&day&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+"T12:00:00Z"))&&new Date(day+"T12:00:00Z").toISOString().slice(0,10)===day&&!isPrescriptionOnly(row)&&!isFutureAcquisition(row,todayISO));
}
export type ManufacturerHistoryItem={key:string;manufacturerId:string|null;name:string;lastDate:string;lastAcquisitionId:string;eventIds:string[];count:number};
export function groupRecordedManufacturerAcquisitions(rows:readonly Renovacao[],todayISO:string):ManufacturerHistoryItem[]{
 const groups=new Map<string,ManufacturerHistoryItem>(),seen=new Set<string>();
 // Preserve the canonical acquisition ordering, independent of input order.
 const sorted=rows.filter(row=>isRecordedManufacturerAcquisition(row,todayISO)).sort((a,b)=>renewalEventDate(b).localeCompare(renewalEventDate(a))||String(b.created_at||"").localeCompare(String(a.created_at||""))||String(b.id).localeCompare(String(a.id)));
 for(const row of sorted){
  const id=row.id!;if(seen.has(id))continue;seen.add(id);
  const meta=readManufacturerMetadata(row.observacoes),raw=meta.manufacturer?.trim();
  if(!raw||/^(?:n[aã]o informad[oa]|desconhecid[oa]|n[aã]o identificad[oa])$/i.test(raw))continue;
  const known=recognizedManufacturerM129(raw);
  const manufacturerId=known?"catalogo:"+manufacturerKeyM129(known.label):meta.manufacturerId?.startsWith("declarado:")?meta.manufacturerId:null;
  // An unrecognized label alone is not proof of a shared manufacturer ID.
  const key=known?manufacturerId!:manufacturerId?JSON.stringify([manufacturerId,manufacturerComparisonKeyM129(raw)]):"acquisition:"+id;
  const existing=groups.get(key);
  if(existing){existing.eventIds.push(id);existing.count++;continue;}
  groups.set(key,{key,manufacturerId,name:known?.label??raw,lastDate:row.data_aquisicao!,lastAcquisitionId:id,eventIds:[id],count:1});
 }
 return [...groups.values()];
}
