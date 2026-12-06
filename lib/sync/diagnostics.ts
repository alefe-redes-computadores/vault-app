"use client";
// VAULT_SYNC_DIAGNOSTICS_V68
// Diagnóstico estritamente local: não envia conteúdo clínico, IDs ou payloads.

export interface VaultPullMetric {
  table: string;
  durationMs: number;
  ok: boolean;
  at: string;
}

export interface VaultPullRun {
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
  tables: VaultPullMetric[];
  failedTables?: number;
  incomplete?: boolean;
}

const KEY = "vault_sync_diagnostics_v68";
const MAX_TABLE_METRICS = 80;
let notificationQueued = false;
// Current-process metrics remain available if localStorage is temporarily unavailable.
let currentPullRun: VaultPullRun | null = null;
function notifyDiagnosticsChanged() {
  if (typeof window === "undefined" || notificationQueued) return;
  notificationQueued = true;
  queueMicrotask(() => {
    notificationQueued = false;
    if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("vault:sync-diagnostics"));
  });
}

function read(): VaultPullRun {
  if(currentPullRun)return currentPullRun;
  if (typeof window === "undefined") {
    return { startedAt: "", finishedAt: null, durationMs: null, tables: [] };
  }
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { startedAt: "", finishedAt: null, durationMs: null, tables: [] };
    const parsed = JSON.parse(raw) as VaultPullRun;
    return {
      startedAt: typeof parsed.startedAt === "string" ? parsed.startedAt : "",
      finishedAt: typeof parsed.finishedAt === "string" ? parsed.finishedAt : null,
      durationMs: typeof parsed.durationMs === "number" ? parsed.durationMs : null,
      tables: Array.isArray(parsed.tables) ? parsed.tables.slice(-MAX_TABLE_METRICS) : [],
      failedTables: Number.isSafeInteger(parsed.failedTables)&&Number(parsed.failedTables)>=0?parsed.failedTables:undefined,
      incomplete: parsed.incomplete===true,
    };
  } catch {
    return { startedAt: "", finishedAt: null, durationMs: null, tables: [] };
  }
}

function write(value: VaultPullRun) {
  currentPullRun=value;
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
    notifyDiagnosticsChanged();
  } catch {}
}

export function beginPullDiagnostics() {
  write({
    startedAt: new Date().toISOString(),
    finishedAt: null,
    durationMs: null,
    tables: [],
    failedTables: 0,
    incomplete: false,
  });
}

export function recordPullTable(table: string, durationMs: number, ok: boolean) {
  const current = read();
  write({
    ...current,
    failedTables: getPullFailureCount(current)+(ok?0:1),
    tables: [
      ...current.tables,
      {
        table,
        durationMs: Math.max(0, Math.round(durationMs)),
        ok,
        at: new Date().toISOString(),
      },
    ].slice(-MAX_TABLE_METRICS),
  });
}

export function finishPullDiagnostics(owner?:string,failure?:{cause:unknown;result:'failed'|'unknown'}) {
  const current = read();
  const finishedAt = new Date().toISOString();
  const started = Date.parse(current.startedAt);
  const finished = Date.parse(finishedAt);
  write({
    ...current,
    finishedAt,
    incomplete: Boolean(failure)||getPullFailureCount(current)>0,
    durationMs:
      Number.isFinite(started) && Number.isFinite(finished)
        ? Math.max(0, finished - started)
        : null,
  });
  // A background pull is also an operational attempt, not just manual sync.
  // Retain evidence even when a later retry replaces the latest table metrics.
  if(failure)recordOperationEvidence(owner,"pull","pull",failure.result,classifyOperationReason(failure.cause));
  else if(getPullFailureCount(current)>0)recordOperationEvidence(owner,"pull","pull","unknown","unknown");
  else if(current.startedAt&&current.tables.length>0)recordOperationEvidence(owner,"pull","complete","confirmed","none");
}

export function getPullDiagnostics(): VaultPullRun {
  return read();
}

/** Only reported cloud table failures. Never infer completion from an empty queue. */
export function getPullFailureCount(run: VaultPullRun): number {
  return Math.max(run.failedTables??0,run.tables.filter((metric) => metric.ok === false).length);
}

export function getPullFailureMessage(run: VaultPullRun = getPullDiagnostics()): string | null {
  const count = getPullFailureCount(run);
  return count > 0 ? `${count} tabela(s) tiveram falha na leitura da nuvem.` : run.incomplete ? "Leitura da nuvem não concluída." : null;
}

export function clearPullDiagnostics() {
  currentPullRun=null;
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(KEY);
    notifyDiagnosticsChanged();
  } catch {}
}


// P0: account-scoped operational evidence, separate from the latest pull.
// Persist only fixed categories, generated correlation IDs and timestamps.
// Keep a bounded failure history even when a later attempt succeeds.
const OP_KEY = "vault_operation_diagnostics_v1:";
const MAX_OPERATIONS = 40;
const operations = ["medication-create","medication-edit","form","manual-sync","pull"] as const;
const stages = ["validation","catalog","local","relation","rollback","pull","push","confirmation","complete","unknown"] as const;
const results = ["failed","pending","confirmed","unknown"] as const;
const reasons = ["validation","catalog","local-rejection","authorization","timeout","remote-rejection","conflict","concurrent","pending","unknown","none"] as const;
type OperationCategory = typeof operations[number];
type OperationStage = typeof stages[number];
type OperationResult = typeof results[number];
type OperationReason = typeof reasons[number];
export type OperationEvidence = { id:string; at:string; operation:OperationCategory; stage:OperationStage; result:OperationResult; reason:OperationReason };
const operationIdPattern = /^[a-z0-9-]{8,64}$/;
function operationKey(owner:string){return OP_KEY+encodeURIComponent(owner);}
function validOwner(owner:unknown):owner is string{return typeof owner==="string"&&owner.length>0&&owner.length<=256;}
function validEvidence(x:unknown):x is OperationEvidence{
  if(!x||typeof x!=="object")return false;
  const e=x as OperationEvidence;
  return typeof e.id==="string"&&operationIdPattern.test(e.id)&&typeof e.at==="string"&&Number.isFinite(Date.parse(e.at))&&operations.includes(e.operation)&&stages.includes(e.stage)&&results.includes(e.result)&&reasons.includes(e.reason);
}
export function readOperationEvidence(owner:string|undefined):OperationEvidence[]{
  if(typeof window==="undefined"||!validOwner(owner))return [];
  try{
    const parsed:unknown=JSON.parse(localStorage.getItem(operationKey(owner))??"[]");
    return Array.isArray(parsed)?parsed.filter(validEvidence).slice(0,MAX_OPERATIONS).map(e=>({id:e.id,at:e.at,operation:e.operation,stage:e.stage,result:e.result,reason:e.reason})):[];
  }catch{return [];}
}
export function classifyOperationReason(cause:unknown):OperationReason{
  const message=cause instanceof Error?cause.message:typeof cause==="string"?cause:cause&&typeof cause==="object"?[("code" in cause&&typeof cause.code==="string")?cause.code:"",("message" in cause&&typeof cause.message==="string")?cause.message:""].join(" "):"";
  if(/M02_RESIDUAL_LOCAL_ONLY_MUTATION|M02_RESIDUAL_QUEUE_LOCAL_IDENTITY|M02_RESIDUAL_|M02_METADATA_INITIAL_STOCK|M02_METADATA_MED_CREATE|TransactionInactiveError|ConstraintError|QuotaExceededError|Cadastro ou referência sem confirmação na fila local/.test(message))return "local-rejection";
  if(/referência selecionada|referência contém dados incompatíveis/i.test(message))return "catalog";
  if(/Nome obrigatório|período e os horários|Quantidade inválida|Confirme que o saldo atual foi conferido|informe o saldo atual contado/i.test(message))return "validation";
  if(/Outra conta|em andamento|SESSION_CHANGED|ACCOUNT_CHANGED/i.test(message))return "concurrent";
  if(/tempo limite|timeout|timed?\s*out|Failed to fetch|NetworkError|AbortError|REMOTE_UNAVAILABLE|PGRST003|\b57014\b/i.test(message))return "timeout";
  if(/autenticad|sessão|JWT|\b401\b|\b403\b|42501/i.test(message))return "authorization";
  if(/(?:^|_)CAS(?:_|\b)|\b409\b|_CONFLICT_/i.test(message))return "conflict";
  if(/_REJECTED_|\b23502\b|\b23503\b|\b23514\b|\b22P02\b/i.test(message))return "remote-rejection";
  if(/confirmação.*pendente|_ACK|aguarda sincronização|etapa adicional não confirmada|Aguarde a confirmação/i.test(message))return "pending";
  return "unknown";
}
export function recordOperationEvidence(owner:string|undefined, operation:OperationCategory, stage:OperationStage, result:OperationResult, reason:OperationReason):string|null{
  if(typeof window==="undefined"||!validOwner(owner))return null;
  try{
    const id=crypto.randomUUID(),at=new Date().toISOString();
    const next={id,at,operation,stage,result,reason};
    if(!validEvidence(next))return null;
    const all=[next,...readOperationEvidence(owner)];
    // Reserve history for failures, even after repeated successful refreshes.
    const failures=all.filter(e=>e.result==="failed"||e.result==="unknown").slice(0,MAX_OPERATIONS/2);
    const other=all.filter(e=>e.result!=="failed"&&e.result!=="unknown").slice(0,MAX_OPERATIONS-failures.length);
    localStorage.setItem(operationKey(owner),JSON.stringify([...failures,...other].sort((x,y)=>y.at.localeCompare(x.at))));
    notifyDiagnosticsChanged();
    return id;
  }catch{return null;}
}
