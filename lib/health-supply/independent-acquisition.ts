import type {Medicamento,Renovacao} from "@/lib/types";

/** Persist the decision in the existing receipt notes: a human-readable,
 * factual provenance line, not a new clinical authority or a reason invented
 * for the acquisition. Existing R6 receipt projection includes observacoes. */
export const INDEPENDENT_ACQUISITION_NOTE="Fornecimento habitual mantido nesta aquisição independente.";
export const HABITUAL_SUPPLY_FIELDS=["tipo_aquisicao","farmacia_id","farmacia","data_retorno_sus"] as const;
const lines=(notes:string|null|undefined)=>String(notes??"").split(/\r?\n/);
export const hasIndependentAcquisitionDecision=(notes:string|null|undefined)=>lines(notes).includes(INDEPENDENT_ACQUISITION_NOTE);
export function supplyDecisionNotes(notes:string|null|undefined,preserve:boolean):string|null{
 const clean=lines(notes).filter(line=>line!==INDEPENDENT_ACQUISITION_NOTE).join("\n").trim();
 return [clean,preserve?INDEPENDENT_ACQUISITION_NOTE:""].filter(Boolean).join("\n")||null;
}
export function shouldPreserveIndependentSupply(event:Pick<Renovacao,"tipo_aquisicao"|"data_proxima_retirada"|"data_retorno_sus">,med:Pick<Medicamento,"tipo_aquisicao"|"data_retorno_sus">,options:{somenteAquisicao?:boolean;retiradaId?:string;preservarOrigemPontual?:boolean}){
 const independent=options.somenteAquisicao===true&&!options.retiradaId&&event.tipo_aquisicao==="comprado"&&!event.data_proxima_retirada&&!event.data_retorno_sus;
 if(options.preservarOrigemPontual===true&&!independent)throw Error("Aquisição independente incompatível com o vínculo ou planejamento informado.");
 // Previous clients do not send the option. Preserve a known public route
 // rather than interpreting an isolated purchase as an explicit route change.
 return independent&&(options.preservarOrigemPontual===true||med.tipo_aquisicao==="sus"||!!med.data_retorno_sus);
}
