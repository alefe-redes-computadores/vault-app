/** Versioned, additive metadata for the existing Brain snapshot. No new ledger or writer. */
export type ProducerEvidence = {
  version: 1;
  producer: string;
  kind: "fato_registrado" | "evidencia_documental" | "observacao_calculada" | "inferencia_sustentada" | "hipotese" | "conhecimento_externo" | "evidencia_insuficiente";
  label: string;
  limitation: string;
  refs: Array<{ kind: "medicamento" | "dose_log" | "documento" | "tratamento" | "consulta" | "exame" | "cirurgia" | "registro" | "retirada" | "renovacao" | "fornecimento" | "fornecimento_ciclo"; id: string }>;
  /** Civil observation date/window, not an invented clinical timestamp. */
  window?: { from: string; to: string };
};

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
const kinds = new Set<ProducerEvidence["refs"][number]["kind"]>(["medicamento","dose_log","documento","tratamento","consulta","exame","cirurgia","registro","retirada","renovacao","fornecimento","fornecimento_ciclo"]);
const nonblank = (v:unknown):v is string => typeof v==="string" && !!v.trim();
const civilDate = (v:unknown):v is string => {if(typeof v!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+"T00:00:00Z");return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;};
export function readProducerEvidence(value: unknown): ProducerEvidence[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item):ProducerEvidence[]=>{
    if (!item || item.version!==1 || !nonblank(item.producer) ||
        !Object.prototype.hasOwnProperty.call(adopted,item.producer) ||
        !adopted[item.producer].includes(item.kind) || !nonblank(item.label) ||
        !nonblank(item.limitation) || !Array.isArray(item.refs)) return [];
    const refs:ProducerEvidence["refs"] = [], seen=new Set<string>();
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
  return JSON.stringify([...new Set(evidence.map(item=>JSON.stringify([
    item.producer,item.kind,item.label,item.limitation,
    item.refs.map(ref=>JSON.stringify([ref.kind,ref.id])).sort(),item.window?.from??null,item.window?.to??null
  ])))].sort());
}
