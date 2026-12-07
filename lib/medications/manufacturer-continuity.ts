import {declaredMedicationManufacturerV26} from "@/lib/clinical/episode-m1";
import type {Medicamento,Renovacao} from "@/lib/types";
import {ownedMedicationRenewals} from "@/lib/health-intelligence/medication-owner-events";
import {isPrescriptionOnly,isFutureAcquisition,renewalEventDate} from "@/lib/health-supply/renewal-event";
import {readManufacturerMetadata} from "./manufacturer-experience";
import {manufacturerComparisonKeyM129} from "./manufacturer-catalog-m129";
/** Read-only manufacturer projection. Acquisition, label, catalog and use are
 * independent authorities. Never infer the physical origin of a dose. */
export function projectManufacturerContinuity(med:Pick<Medicamento,"id"|"user_id"|"person_id"|"laboratorio_etiqueta"|"contexto_clinico_m1">,rows:readonly Renovacao[],todayISO:string,catalog?:string|null){
 const acquisitions=ownedMedicationRenewals(rows,med).filter(row=>row.id&&!isPrescriptionOnly(row)&&!isFutureAcquisition(row,todayISO)).sort((a,b)=>renewalEventDate(b).localeCompare(renewalEventDate(a))||String(b.created_at||"").localeCompare(String(a.created_at||""))||String(b.id).localeCompare(String(a.id)));
 const latestAcquisition=acquisitions[0]??null,latestManufacturer=readManufacturerMetadata(latestAcquisition?.observacoes).manufacturer??null;
 const label=declaredMedicationManufacturerV26(med);
 const compactLabel=latestAcquisition?latestManufacturer:label;
 const summary=latestAcquisition?`Últ. aquisição: ${latestManufacturer||"não informado"}`:label?`Etiqueta: ${label}`:null;
 return {acquisitions,latestAcquisition,latestManufacturer,label,compactLabel,catalog:catalog?.trim()||null,summary,
  differs:!!(label&&latestManufacturer&&manufacturerComparisonKeyM129(label)!==manufacturerComparisonKeyM129(latestManufacturer)),
  description:`Etiqueta declarada: ${label||"não informada"} · Última aquisição: ${latestAcquisition?latestManufacturer||"fabricante não informado":"não registrada"} · Aquisição não confirma início de uso.`};
}
