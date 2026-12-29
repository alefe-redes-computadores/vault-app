import type {Medicamento,Renovacao} from "@/lib/types";

// Shared wire-level provenance; keep the transport domain independent of UI and application types.
export {INDEPENDENT_ACQUISITION_NOTE,HABITUAL_SUPPLY_FIELDS,hasIndependentAcquisitionDecision,supplyDecisionNotes} from '../dose-premium/independent-acquisition-provenance';

export function shouldPreserveIndependentSupply(event:Pick<Renovacao,"tipo_aquisicao"|"data_proxima_retirada"|"data_retorno_sus">,med:Pick<Medicamento,"tipo_aquisicao"|"data_retorno_sus">,options:{somenteAquisicao?:boolean;retiradaId?:string;preservarOrigemPontual?:boolean}){
 const independent=options.somenteAquisicao===true&&!options.retiradaId&&event.tipo_aquisicao==="comprado"&&!event.data_proxima_retirada&&!event.data_retorno_sus;
 if(options.preservarOrigemPontual===true&&!independent)throw Error("Aquisição independente incompatível com o vínculo ou planejamento informado.");
 // Previous clients do not send the option. Preserve a known public route
 // rather than interpreting an isolated purchase as an explicit route change.
 return independent&&(options.preservarOrigemPontual===true||med.tipo_aquisicao==="sus"||!!med.data_retorno_sus);
}
