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
