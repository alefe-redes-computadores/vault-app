/** Versioned, additive metadata for the existing Brain snapshot. No new ledger or writer. */
export type ProducerEvidenceV1 = {
  version: 1;
  producer: string;
  kind: "fato_registrado" | "evidencia_documental" | "observacao_calculada" | "inferencia_sustentada" | "hipotese" | "conhecimento_externo" | "evidencia_insuficiente";
  label: string;
  limitation: string;
  refs: Array<{ kind: "medicamento" | "dose_log" | "documento" | "tratamento" | "consulta" | "exame" | "cirurgia" | "registro" | "retirada" | "renovacao" | "fornecimento" | "fornecimento_ciclo" | "exam_order" | "exam_session" | "exam_order_item"; id: string }>;
  /** Civil observation date/window, not an invented clinical timestamp. */
  window?: { from: string; to: string };
};

/** Additive V2 for exact Vital snapshots. V1 remains byte-compatible. */
export type VitalNutritionAttribute="coverage"|"energy_kcal"|"protein_g"|"carbohydrate_g"|"fat_g"|"fiber_g";
export type VitalMealEvidenceRef={kind:"vital_meal";id:string;revision:number;digest:string};
export type VitalNutritionEvidence={version:2;producer:"vital-nutrition-observations";kind:"observacao_calculada"|"evidencia_insuficiente";attribute:VitalNutritionAttribute;label:string;limitation:string;refs:VitalMealEvidenceRef[];window:{from:string;to:string}};
export type ProducerEvidence=ProducerEvidenceV1|VitalNutritionEvidence;
const vitalAttributes=new Set<VitalNutritionAttribute>(["coverage","energy_kcal","protein_g","carbohydrate_g","fat_g","fiber_g"]);
const vitalId=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const exact=(v:object,keys:string[])=>Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
function readVitalEvidence(item:any):VitalNutritionEvidence[]{
 if(!item||item.version!==2||item.producer!=="vital-nutrition-observations"||!exact(item,["version","producer","kind","attribute","label","limitation","refs","window"])||!["observacao_calculada","evidencia_insuficiente"].includes(item.kind)||!vitalAttributes.has(item.attribute)||!nonblank(item.label)||!nonblank(item.limitation)||!Array.isArray(item.refs)||item.refs.length<1||item.refs.length>2000||!item.window||!exact(item.window,["from","to"])||!civilDate(item.window.from)||!civilDate(item.window.to)||item.window.from>item.window.to)return [];
 const refs:VitalMealEvidenceRef[]=[],seen=new Map<string,string>();
 for(const ref of item.refs){if(!ref||!exact(ref,["kind","id","revision","digest"])||ref.kind!=="vital_meal"||typeof ref.id!=="string"||!vitalId.test(ref.id)||!Number.isSafeInteger(ref.revision)||ref.revision<1||typeof ref.digest!=="string"||!/^[a-f0-9]{64}$/.test(ref.digest))return [];
  const identity=JSON.stringify([ref.revision,ref.digest]);const old=seen.get(ref.id);if(old!==undefined){if(old!==identity)return [];continue;}seen.set(ref.id,identity);refs.push({kind:"vital_meal",id:ref.id,revision:ref.revision,digest:ref.digest});}
 return [{version:2,producer:"vital-nutrition-observations",kind:item.kind,attribute:item.attribute,label:item.label,limitation:item.limitation,refs,window:{from:item.window.from,to:item.window.to}}];
}
/** Only known, explicitly migrated producers may declare the adopted nature.
 * Legacy or malformed metadata remains untyped; this is not a clinical validation.
 */
const adopted: Readonly<Record<string, readonly ProducerEvidence["kind"][]>> = {
  "medication-availability": ["observacao_calculada"],
  "recorded-dose-routine": ["observacao_calculada"],
  "supply-insights": ["observacao_calculada","fato_registrado"],
  "longitudinal-insights": ["observacao_calculada"],
  "health-factor-observations": ["observacao_calculada"],
  "device-trend-insights": ["observacao_calculada"],
  "care-continuity": ["observacao_calculada"],
  "medication-longitudinal-risk": ["observacao_calculada"],
  "brain-v52-context": ["observacao_calculada","fato_registrado"],
  "care-rhythm": ["observacao_calculada"],
  "medication-safety": ["fato_registrado","observacao_calculada","hipotese"],
  "health-context-validation": ["observacao_calculada"],
  "treatment-overview": ["observacao_calculada"],
  "dose-history": ["observacao_calculada"],
  "medication-access": ["observacao_calculada"],
  "symptom-sos-aggregation": ["observacao_calculada"],
  "health-record-pattern": ["observacao_calculada"],
  "registered-agenda": ["observacao_calculada"],
  "behavior-insights": ["observacao_calculada"],
  "lifestyle-insights": ["observacao_calculada"],
  "hydration-insights": ["observacao_calculada"],
  "temporary-course-insights": ["observacao_calculada"],
};
const kinds = new Set<ProducerEvidenceV1["refs"][number]["kind"]>(["medicamento","dose_log","documento","tratamento","consulta","exame","cirurgia","registro","retirada","renovacao","fornecimento","fornecimento_ciclo","exam_order","exam_session","exam_order_item"]);
const nonblank = (v:unknown):v is string => typeof v==="string" && !!v.trim();
const civilDate = (v:unknown):v is string => {if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;};
export function readProducerEvidence(value: unknown): ProducerEvidence[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item):ProducerEvidence[]=>{
    if(item?.version===2)return readVitalEvidence(item);
    if (!item || item.version!==1 || !nonblank(item.producer) ||
        !Object.prototype.hasOwnProperty.call(adopted,item.producer) ||
        !adopted[item.producer].includes(item.kind) || !nonblank(item.label) ||
        !nonblank(item.limitation) || !Array.isArray(item.refs)) return [];
    const refs:ProducerEvidenceV1["refs"] = [], seen=new Set<string>();
    for(const ref of item.refs){
      if(!ref || !kinds.has(ref.kind) || !nonblank(ref.id)) return [];
      const key=JSON.stringify([ref.kind,ref.id]);
      if(!seen.has(key)){seen.add(key);refs.push({kind:ref.kind,id:ref.id});}
    }
    return [{version:1,producer:item.producer,kind:item.kind,label:item.label,limitation:item.limitation,refs,
      ...(item.window&&civilDate(item.window.from)&&civilDate(item.window.to)&&item.window.from<=item.window.to?{window:{from:item.window.from,to:item.window.to}}:{})}];
  });
}
/** Order and duplicate references do not create a new material event. */
export function producerEvidenceIdentity(value:unknown):string|null {
  const evidence=readProducerEvidence(value);
  if(!evidence.length)return null;
  return JSON.stringify([...new Set(evidence.map(item=>JSON.stringify(item.version===2?[
    2,item.producer,item.kind,item.attribute,item.label,item.limitation,item.refs.map(ref=>JSON.stringify([ref.kind,ref.id,ref.revision,ref.digest])).sort(),item.window.from,item.window.to
  ]:[
    item.producer,item.kind,item.label,item.limitation,
    item.refs.map(ref=>JSON.stringify([ref.kind,ref.id])).sort(),item.window?.from??null,item.window?.to??null
  ])))].sort());
}
