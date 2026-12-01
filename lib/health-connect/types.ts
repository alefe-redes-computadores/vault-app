import type { HealthMetric } from "@/lib/health-profile/types";
export const SAMSUNG_ORIGIN = "com.sec.android.app.shealth";
export const CONNECT_METRICS: HealthMetric[] = ["sono", "peso", "pressao_arterial", "frequencia_cardiaca", "oxigenacao", "caminhada", "passos", "hrv_rmssd"];
export interface ConnectRecord {
  id: string;
  origin: string;
  type: HealthMetric;
  time: string;
  value: number;
  second?: number;
  start?: string;
  end?: string;
  dailyAverage?: boolean;
  /** Total diário agregado, nunca amostra pontual. */
  dailyTotal?: boolean;
  /** Provider revision when available; aggregate records have no provider revision. */
  lastModified?: string;
}
/** Configuration belongs to this phone and account, never to the active-person default. */
export interface ConnectConnection {
  id: string;
  user_id: string;
  person_id: string;
  revision: string;
  types: HealthMetric[];
  device_ids: Partial<Record<HealthMetric, string>>;
  auto_sync: boolean;
  /** Separate, explicit foreground nutritional consent for this device/person. */
  nutrition_read?: boolean;
  last_synced: string | null;
  last_attempt_at?: string | null;
  sync_history?: ConnectSyncRun[];
  last_error: string | null;
}
export interface ConnectSyncRun {
  id: string;
  started_at: string;
  completed_at?: string | null;
  status: "running" | "success" | "error";
  added?: number;
  updated?: number;
  duplicate?: number;
  deleted?: number;
  invalid?: number;
  ambiguous?: number;
  kept?: number;
  error?: string;
}
export interface ConnectImport {
  id: string;
  user_id: string;
  person_id: string;
  record_id?: string;
  source_revision?: string;
  /** Timestamp supplied by the provider, not an invented provider revision. */
  source_observed_at?: string;
  /** Original ambiguous alias retained for review; never proof of provider identity. */
  legacy_record_id?: string;
  /** Laboratory ledger requiring fresh durable receipt; cannot fall back to local-only review. */
  authority_required?: true;
  /** Exact observed/acknowledged canonical revision, never a timestamp-derived version. */
  canonical_head?: import('./canonical-write').CanonicalHead;
  /** A distinct source remains pending until the coupled review/write ACK. */
  canonical_pending?: string;
  /** Local review intent/ACK; not exportable or authority without a fresh server read. */
  authority_intent?: import("./review-session").HealthReviewIntent;
  /** Local-only review evidence; never inferred identity or part of aggregates. */
  review?: {state:'pending'|'kept_existing'|'confirmed_distinct'|'source_conflict';record:ConnectRecord;candidate_ids:string[];candidate_proofs?:{id:string;digest:string}[];read_at:string;reviewed_at?:string};
}
export interface ConnectStatus {
  availability: "available" | "update_required" | "unavailable" | "web" | "apk_update";
  granted: HealthMetric[];
  /** Declaração explícita do plugin Android. APK legado não tem esta chave. */
  supported?: HealthMetric[];
  scopeBindingVersion?: 1;
}
