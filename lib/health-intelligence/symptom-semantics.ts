/** Lexical retrieval only. No diagnosis, no adverse-event inference and no clinical write.
 * The original narrative is preserved; mixed, uncertain or other-person reports
 * never become positive occurrences by keyword matching.
 */
export type SymptomNarrativeInput={categoria?:string;nome?:string;tipo?:string;observacoes?:string;contexto?:string};
export type SymptomMention={concept:string;subject:"self_candidate"|"third_party"|"unknown";polarity:"reported_candidate"|"negated"|"uncertain";when:"today"|"yesterday"|"past"|"unspecified";clause:string};
export type SymptomConceptCandidate = ({status:"candidate";concept:string} | {status:"ambiguous"|"unknown"}) & {original:string;mentions:SymptomMention[];originalText:readonly string[]};
const normalize=(value:string)=>value.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLocaleLowerCase("pt-BR").trim().replace(/\s+/g," ");
const aliases:Readonly<Record<string,string>>={
 "intestino preso":"constipação intestinal","prisao de ventre":"constipação intestinal","constipacao intestinal":"constipação intestinal",
 "enjoo":"náusea","enjoos":"náusea","nausea":"náusea","nauseas":"náusea","vontade de vomitar":"náusea",
 "boca seca":"secura da boca","boca muito seca":"secura da boca","secura da boca":"secura da boca","xerostomia":"secura da boca",
 "muito sono":"sonolência","sonolencia":"sonolência","tremedeira":"tremor","tremores":"tremor","tremor":"tremor",
 "tontura":"tontura","cabeca doendo":"cefaleia","dor de cabeca":"cefaleia","cefaleia":"cefaleia",
 "coracao acelerado":"frequência percebida elevada","falta de ar":"dispneia","dor":"dor não especificada"
};
const third=/\b(meu pai|minha mae|meu filho|minha filha|meu irmao|minha irma|meu marido|minha esposa|outra pessoa|terceir[oa]|relato de outra pessoa)\b/;
const negated=/\b(nao|sem|nunca|ausencia de|nega|negou)\b/;
const uncertain=/\b(nao sei|talvez|parecia|parece|acho|suspeito|pode ser|possivelmente|duvida|se foi)\b/;
const temporal=/\b(hoje|ontem|anteontem|amanha|passado|historico|antes|ha dias|ha semanas|no mes anterior)\b/;
const when=(s:string):SymptomMention["when"]=>/\bontem\b/.test(s)?"yesterday":/\bhoje\b/.test(s)?"today":/\b(anteontem|passado|historico|antes|ha dias|ha semanas)\b/.test(s)?"past":"unspecified";
const phrases=Object.keys(aliases).sort((a,b)=>b.length-a.length);
function mentionsFor(text:string):SymptomMention[]{
 const result:SymptomMention[]=[];
 for(const original of text.split(/\s+mas\s+|[.;!?\n]+/i)){
  const clause=normalize(original);if(!clause)continue;
  const subject=third.test(clause)?"third_party":uncertain.test(clause)?"unknown":"self_candidate";
  const polarity=uncertain.test(clause)?"uncertain":negated.test(clause)?"negated":"reported_candidate";
  let unmatched=clause;
  const concepts=new Set<string>();
  for(const phrase of phrases){
   const match=new RegExp("\\b"+phrase+"\\b","g");
   if(!match.test(unmatched))continue;
   unmatched=unmatched.replace(new RegExp("\\b"+phrase+"\\b","g")," ");
   if(!concepts.has(aliases[phrase])){concepts.add(aliases[phrase]);result.push({concept:aliases[phrase],subject,polarity,when:when(clause),clause:original});}
  }
 }
 return result;
}
export function symptomConceptCandidate(record:SymptomNarrativeInput):SymptomConceptCandidate {
 const original=record.nome||record.tipo||"";
 const originalText=[original,record.observacoes,record.contexto].filter((x):x is string=>typeof x==="string"&&!!x.trim());
 const base={original,originalText,mentions:record.categoria==="sintoma"?originalText.flatMap(mentionsFor):[]};
 if(record.categoria!=="sintoma")return {...base,status:"unknown"};
 const label=normalize(original),note=normalize([record.observacoes,record.contexto].filter(Boolean).join(" "));
 // Mixed narratives, explicit relative chronology, third parties and uncertainty
 // need human context. No date is fabricated from the record creation timestamp.
 if(third.test(label+" "+note)||negated.test(label+" "+note)||temporal.test(label+" "+note)||uncertain.test(note))
   return {...base,status:"ambiguous"};
 if(uncertain.test(label))return {...base,status:"unknown"};
 const clean=label.replace(/\s+durante a (manha|tarde|noite)$/,"");
 return Object.prototype.hasOwnProperty.call(aliases,clean)?{...base,status:"candidate",concept:aliases[clean]}:{...base,status:"unknown"};
}
/** Structured symptom labels remain user reports, not confirmed clinical facts.
 * Keep ambiguous/negative narratives in the journal; exclude only automatic
 * positive occurrence counting and temporal correlation. */
export function eligibleSymptomOccurrence(record:SymptomNarrativeInput):boolean {
 if(record.categoria!=="sintoma")return false;
 const result=symptomConceptCandidate(record);
 if(result.status==="ambiguous")return false;
 const label=normalize(result.original);
 if(uncertain.test(label)||result.mentions.some(m=>m.subject!=="self_candidate"||m.polarity!=="reported_candidate"||m.when!=="unspecified"))return false;
 return Boolean(label)&& (result.status==="candidate"||(!/[.!?;]|\b(tive|teve|estou|esta|senti|sentiu|parecia|aconteceu|voltou|disse)\b/.test(label)));
}
