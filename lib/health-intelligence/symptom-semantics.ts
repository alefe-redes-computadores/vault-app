/** Lexical retrieval only, not diagnosis or a medication adverse-event matcher.
 * Keep the original record and do not merge clinical identities by symptom label.
 */
export type SymptomConceptCandidate = {status:"candidate";concept:string;original:string} | {status:"ambiguous"|"unknown";original:string};
const normalize=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim().replace(/\s+/g," ");
const aliases:Readonly<Record<string,string>>={
  "intestino preso":"constipação intestinal","prisao de ventre":"constipação intestinal","constipacao intestinal":"constipação intestinal",
  "enjoo":"náusea","nausea":"náusea","vontade de vomitar":"náusea",
  "boca seca":"secura da boca","secura da boca":"secura da boca","xerostomia":"secura da boca",
  "muito sono":"sonolência","sonolencia":"sonolência","tremedeira":"tremor","tremor":"tremor",
  "tontura":"tontura","cabeca doendo":"cefaleia","cefaleia":"cefaleia",
  "coracao acelerado":"frequência percebida elevada","falta de ar":"dispneia"
};
/** Explicitly ambiguous label or note blocks only automatic lexical promotion.
 * Notes can be complex; no keyword occurrence alone establishes a positive fact.
 */
export function symptomConceptCandidate(record:{categoria?:string;nome?:string;tipo?:string;observacoes?:string;contexto?:string}):SymptomConceptCandidate {
 const original=record.nome||record.tipo||"";
 if(record.categoria!=="sintoma")return {status:"unknown",original};
 const label=normalize(original),note=normalize([record.observacoes,record.contexto].filter(Boolean).join(" "));
 if(/^(nao|sem|nunca|ausencia de|nega|negou|meu pai|minha mae|meu filho|minha filha|outra pessoa|historico de|tive no passado|relato de)\b/.test(label) ||
    /\b(nao|sem|nunca|nega|negou|historico|passado|terceir[oa]|meu pai|minha mae|meu filho|minha filha)\b/.test(note))
    return {status:"ambiguous",original};
 return Object.prototype.hasOwnProperty.call(aliases,label)?{status:"candidate",concept:aliases[label],original}:{status:"unknown",original};
}
