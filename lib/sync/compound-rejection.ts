// Only exact protocol identifiers may enter the persisted diagnostic. PostgREST
// messages, details, hints and response bodies can contain private values.
const conflicts = new Set([
  "M02_R6_MED_PREIMAGE",
  "M02_R6_RX_PREIMAGE",
  "M02_R5_PREIMAGE_CAS",
  "MACRO02_STOCK_CAS",
  "MACRO02_WITHDRAWAL_CAS",
  "MACRO02_PREDECESSOR",
  "M02_R6_REPLAY_CHANGED",
  "M02_R6_CHILD_ALREADY_COMMITTED",
  "23505",
]);

const rejected = new Set([
  "M02_R6_SHAPE", "M02_R6_SCOPE", "M02_R6_CHILD_POLICY", "M02_R6_CHILD_SCOPE",
  "M02_R6_MED_POSTIMAGE", "M02_R6_PLAN_SCOPE", "M02_R6_PLAN_DATE",
  "MACRO02_ACQUISITION_SHAPE", "MACRO02_ACQUISITION_FACT",
  "MACRO02_DOCUMENT_SCOPE", "MACRO02_WITHDRAWAL_SCOPE",
  "23502", "23503", "23514", "22P02", "PGRST102",
]);

export function compoundResponseDiagnostic(status: number, error: { code?: unknown; message?: unknown }): string {
  if (status === 401 || status === 403) return `M02_COMPOUND_AUTH_HTTP_${status}`;
  if (status === 400 || status === 409 || status === 422) {
    const serverCode = String(error.code ?? "");
    const code = serverCode === "P0001" && typeof error.message === "string" ? error.message : serverCode;
    if (conflicts.has(code)) return `M02_COMPOUND_CONFLICT_${code}`;
    if (rejected.has(code)) return `M02_COMPOUND_REJECTED_${code}`;
    // An unrecognized response does not establish a database rollback.
    return `M02_COMPOUND_REVIEW_HTTP_${status}`;
  }
  const code = Number.isInteger(status) && status >= 100 && status <= 599 ? status : "UNKNOWN";
  return `M02_COMPOUND_REMOTE_UNAVAILABLE_HTTP_${code}`;
}

export function compoundReviewReason(message: string): "conflict" | "rejected" | "unknown" | null {
  if (message.startsWith("M02_COMPOUND_CONFLICT_") && conflicts.has(message.slice("M02_COMPOUND_CONFLICT_".length))) return "conflict";
  if (message.startsWith("M02_COMPOUND_REJECTED_") && rejected.has(message.slice("M02_COMPOUND_REJECTED_".length))) return "rejected";
  if (/^M02_COMPOUND_(?:REVIEW_HTTP_(?:400|409|422)|REMOTE_UNAVAILABLE_HTTP_400)$/.test(message)) return "unknown";
  return null;
}
