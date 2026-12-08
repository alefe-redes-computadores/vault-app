"use client";

import { useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import type { Medicamento, MedicationCatalogSnapshot } from "@/lib/types";
import type { MedicationReference } from "@/lib/medication-intelligence/types";
import { normalizeMedicationText } from "@/lib/medication-intelligence/normalize";
import { catalogLookupNameSTB, catalogAuthorityForMedicationSTB, catalogReferenceUsableSTB, catalogScopeSTB, chooseUnambiguousCatalogReferenceSTB, catalogPreserveIngredientEvidenceSTB, catalogPresentationFitSTB, catalogExactPresentationSTB, catalogIdentityReviewSTB, type CatalogIdentityReviewSTB } from "@/lib/health/medication-reference-fit-stb";
import { supabaseMedicationCatalogProvider } from "@/lib/medication-catalog";
import {
  type MedicationCatalogAuthorityState,
} from "@/lib/medication-catalog/authority";
import { isPharmaceuticallyEquivalentName } from "@/lib/medication-catalog/pharmaceutical-equivalence";
import { persistMedicationCatalogSnapshot } from "@/lib/medication-catalog/persisted-snapshot";
import { referenceQuality, canRefreshSavedCatalogReference } from "@/lib/medication-catalog/selected-reference";
import { medicationCatalogSnapshotFingerprint } from "@/lib/medication-catalog/snapshot-fingerprint";
import {
  resolveMedicationRegulatoryVisual,
  type MedicationRegulatoryVisual,
} from "@/lib/medication-regulatory-visual";

// VAULT_CATALOG_SWR_V98
// Persiste a referência farmacêutica que sustenta a UI, nunca apenas o selo visual.
const CATALOG_CACHE_KEY = "@vault:medication_catalog_resolution:v98";
const CATALOG_CACHE_SCHEMA = 98;
const CATALOG_RESOLUTION_REVISION = 2;
const REFERENCE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MANIFEST_TTL_MS = 24 * 60 * 60 * 1000;
const RETRY_TTL_MS = 15 * 60 * 1000;

type PersistedReference = {
  lookupKey: string;
  reference: MedicationReference;
  catalogSignature: string | null;
  resolvedAt: number;
  quality: number;
  matchKind: "exact" | "pharmaceutical_equivalence";
};

type ResolvedReference = {
  reference: MedicationReference;
  quality: number;
  matchKind: PersistedReference["matchKind"];
};

type CatalogResolutionCache = {
  schema: number;
  catalogSignature: string | null;
  manifestCheckedAt: number;
  manifestRetryAfter: number;
  entries: Record<string, PersistedReference>;
  retryAfter: Record<string, number>;
  resolutionRevision:number;
  identityReviews:Record<string,CatalogIdentityReviewSTB>;
};

type StoreSnapshot = { revision: number };

const emptyCache = (): CatalogResolutionCache => ({
  schema: CATALOG_CACHE_SCHEMA,
  catalogSignature: null,
  manifestCheckedAt: 0,
  manifestRetryAfter: 0,
  entries: {},
  retryAfter: {},
  resolutionRevision:CATALOG_RESOLUTION_REVISION,
  identityReviews:{},
});

let cache: CatalogResolutionCache | null = null;
let storeSnapshot: StoreSnapshot = { revision: 0 };
const serverSnapshot: StoreSnapshot = { revision: 0 };
const listeners = new Set<() => void>();
const inflight = new Map<string, Promise<MedicationReference | null>>();
const selectionEpochs=new Map<string,number>();
export function invalidateEditedCatalogReference(medication:Medicamento):void{
 const key=catalogCacheKeyFor(medication),legacy=legacyCatalogCacheKeyForSTB(medication);
 selectionEpochs.set(key,(selectionEpochs.get(key)??0)+1);
 const current=loadCache();delete current.entries[key];delete current.entries[legacy];delete current.retryAfter[key];delete current.retryAfter[legacy];delete current.identityReviews[key];delete current.identityReviews[legacy];
 // Retain a successfully saved snapshot as the first authority; no stale cache candidate wins.
 const saved=snapshotReference(medication);if(saved)current.entries[key]=saved;
 persistCache();emit();
}
let manifestInflight: Promise<string | null> | null = null;

function loadCache(): CatalogResolutionCache {
  if (cache) return cache;
  cache = emptyCache();
  if (typeof window === "undefined") return cache;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(CATALOG_CACHE_KEY) || "null");
    if (
      parsed &&
      parsed.schema === CATALOG_CACHE_SCHEMA &&
      parsed.entries &&
      typeof parsed.entries === "object"
    ) {
      cache = {
        ...emptyCache(),
        ...parsed,
        entries: parsed.entries,
        // Keep positive offline knowledge; invalidate only old retry decisions.
        retryAfter: parsed.resolutionRevision===CATALOG_RESOLUTION_REVISION ? parsed.retryAfter || {} : {},
        resolutionRevision:CATALOG_RESOLUTION_REVISION,
        identityReviews:parsed.resolutionRevision===CATALOG_RESOLUTION_REVISION&&parsed.identityReviews&&typeof parsed.identityReviews==="object" ? parsed.identityReviews : {},
        manifestCheckedAt:parsed.resolutionRevision===CATALOG_RESOLUTION_REVISION ? parsed.manifestCheckedAt : 0,
      };
    }
  } catch {
    cache = emptyCache();
  }
  return cache ?? (cache = emptyCache());
}

function persistCache(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(CATALOG_CACHE_KEY, JSON.stringify(loadCache()));
  } catch {
    // Cache é aceleração; storage indisponível nunca bloqueia o Vault.
  }
}

function emit(): void {
  storeSnapshot = { revision: storeSnapshot.revision + 1 };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot(): StoreSnapshot {
  loadCache();
  return storeSnapshot;
}

function getServerSnapshot(): StoreSnapshot {
  return serverSnapshot;
}

function lookupKeyFor(medication: Medicamento): string {
  return normalizeMedicationText(medication.nome);
}

/** MED-04: cache entries must NOT collide across account/person, medicine or presentation. */
function legacyCatalogCacheKeyForSTB(medication: Medicamento): string {
  return [
    medication.user_id || "", medication.person_id || "", medication.id || "",
    lookupKeyFor(medication), normalizeMedicationText(medication.dosagem || ""),
    normalizeMedicationText(medication.formato || ""),
    normalizeMedicationText(medication.forma_farmaceutica || ""),
  ].join("::");
}
function catalogCacheKeyFor(medication: Medicamento): string {
  return catalogScopeSTB(medication);
}

function snapshotReference(medication: Medicamento): PersistedReference | null {
  const snapshot = medication.catalog_snapshot;
  if (
    !snapshot ||
    snapshot.schema !== 1 ||
    !snapshot.reference ||
    typeof snapshot.reference !== "object"
  ) return null;

  const reference = snapshot.reference as MedicationReference;
  if (!reference.canonicalName || !Array.isArray(reference.sources) || !catalogReferenceUsableSTB(medication,reference)) return null;
  const resolvedAt = Date.parse(snapshot.resolved_at);
  return {
    lookupKey: snapshot.lookup_key || lookupKeyFor(medication),
    reference,
    catalogSignature: snapshot.catalog_signature,
    resolvedAt: Number.isFinite(resolvedAt) ? resolvedAt : 0,
    quality: snapshot.quality,
    matchKind: snapshot.match_kind,
  };
}

function knownReference(medication: Medicamento): PersistedReference | null {
  const current = loadCache();
  const cached = current.entries[catalogCacheKeyFor(medication)] || current.entries[legacyCatalogCacheKeyForSTB(medication)];
  const local = cached && catalogReferenceUsableSTB(medication,cached.reference) ? cached : null;
  const persisted = snapshotReference(medication);
  if(medication.catalog_snapshot?.selection==="user_confirmed"&&!persisted)return null;
  if (!local) return persisted;
  if (!persisted) return local;
  if(medication.catalog_snapshot?.selection==='user_confirmed'&&local.reference.id!==persisted.reference.id)return persisted;
  // R2: no ranking, recency or regulatory class may bypass preservation of independent facts.
  if(!canRefreshSavedCatalogReference(persisted.reference,local.reference))return persisted;
  // An official exact snapshot must not lose to an unrelated, unverified cache candidate.
  const savedOfficial = resolveMedicationRegulatoryVisual(
    medication, persisted.reference
  ).verified;
  const localOfficial = resolveMedicationRegulatoryVisual(
    medication, local.reference
  ).verified;
  if (savedOfficial !== localOfficial) return savedOfficial ? persisted : local;
  if (persisted.catalogSignature === local.catalogSignature && persisted.reference.id === local.reference.id) {
    const savedClass = resolveMedicationRegulatoryVisual(medication,persisted.reference).classEvidence;
    const localClass = resolveMedicationRegulatoryVisual(medication,local.reference).classEvidence;
    if (Boolean(savedClass)!==Boolean(localClass)) return savedClass ? persisted : local;
  }
  if (catalogPreserveIngredientEvidenceSTB(persisted.reference,local.reference)) return persisted;
  if (catalogPreserveIngredientEvidenceSTB(local.reference,persisted.reference)) return local;
  if(persisted.reference.identitySources===undefined&&local.reference.identitySources!==undefined)return local;
  return local.resolvedAt >= persisted.resolvedAt ? local : persisted;
}

function medicationFingerprint(medication: Medicamento): string {
  return [
    catalogScopeSTB(medication),
    medication.id || "",
    lookupKeyFor(medication),
    medication.dosagem || "",
    medication.formato || "",
    medication.forma_farmaceutica || "",
    medication.tipo_receita || "",
    medicationCatalogSnapshotFingerprint(medication),
  ].join("|");
}

function catalogSignatureFromStatus(status: Awaited<ReturnType<typeof supabaseMedicationCatalogProvider.getStatus>>): string {
  return status.sources
    .map((source) => `${source.id}:${source.version || ""}:${source.verifiedAt || ""}`)
    .sort()
    .join("|");
}

async function refreshCatalogManifest(): Promise<string | null> {
  const current = loadCache();
  const now = Date.now();
  if (current.manifestCheckedAt && now - current.manifestCheckedAt < MANIFEST_TTL_MS) {
    return current.catalogSignature;
  }
  if (current.manifestRetryAfter > now) return current.catalogSignature;
  if (manifestInflight) return manifestInflight;

  manifestInflight = (async () => {
    try {
      const status = await supabaseMedicationCatalogProvider.getStatus();
      const signature = catalogSignatureFromStatus(status);
      const target = loadCache();
      if (signature && target.catalogSignature !== signature) {
        target.retryAfter = {};
        target.identityReviews = {};
      }
      target.catalogSignature = signature || null;
      target.manifestCheckedAt = Date.now();
      target.manifestRetryAfter = 0;
      persistCache();
      return target.catalogSignature;
    } catch {
      const target = loadCache();
      target.manifestRetryAfter = Date.now() + RETRY_TTL_MS;
      persistCache();
      return target.catalogSignature;
    } finally {
      manifestInflight = null;
    }
  })();

  return manifestInflight;
}

function isDeterministicCandidate(
  medication: Medicamento,
  candidate: { matchedText: string; canonicalName: string }
): boolean {
  const persisted = snapshotReference(medication)?.reference;
  const authoritativeTerms = [
    medication.nome,
    catalogLookupNameSTB(medication),
    persisted?.canonicalName,
    persisted?.activeIngredient,
    ...(persisted?.activeIngredients || []),
    ...(persisted?.aliases || []),
  ].map((value) => String(value || "").trim()).filter(Boolean);

  return authoritativeTerms.some((term) => {
    const key = normalizeMedicationText(term);
    return (
      normalizeMedicationText(candidate.matchedText) === key ||
      normalizeMedicationText(candidate.canonicalName) === key ||
      isPharmaceuticallyEquivalentName(candidate.matchedText, term) ||
      isPharmaceuticallyEquivalentName(candidate.canonicalName, term)
    );
  });
}


async function resolveBestReference(
  medication: Medicamento,
  onReview?:(review:CatalogIdentityReviewSTB|null)=>void
): Promise<ResolvedReference | null> {
  const persisted = snapshotReference(medication)?.reference;
  if(medication.catalog_snapshot?.selection==="user_confirmed"&&!persisted?.regulatoryIdentity)return null;
  // A legacy automatic snapshot may be an incomplete historical identity.
  // Refresh by its exact ID first; a different ID can never replace it implicitly.
  let sameIdentity:ResolvedReference|null=null;
  if(persisted?.regulatoryIdentity){
    let refreshed:MedicationReference|null=null;
    try{refreshed=await supabaseMedicationCatalogProvider.getByScopedId(persisted.id,persisted.regulatoryIdentity.referenceType);}catch{/* preserve durable snapshot */}
    if(refreshed&&catalogReferenceUsableSTB(medication,refreshed)&&canRefreshSavedCatalogReference(persisted,refreshed))
      sameIdentity={reference:refreshed,...referenceQuality(medication,refreshed,refreshed.canonicalName,1)};
    const candidate=sameIdentity?.reference??persisted;
    const incomplete=!candidate.activeIngredients?.length||!candidate.ingredientEvidence?.length||!candidate.presentations?.length;
    if(medication.catalog_snapshot?.selection==="user_confirmed"||!incomplete){
      if(sameIdentity)onReview?.(null);
      return sameIdentity;
    }
    // Existing deterministic discovery is diagnostic only for this old snapshot.
    // It may establish ambiguity, not transfer another product's evidence.
  }
  const queries = Array.from(new Set([
    medication.nome,
    catalogLookupNameSTB(medication),
    persisted?.canonicalName,
    persisted?.activeIngredient,
    ...(persisted?.activeIngredients || []),
  ].map((value) => String(value || "").trim()).filter(Boolean)));

  const searches = await Promise.allSettled(
    queries.map((query) => supabaseMedicationCatalogProvider.searchLight(query, {
      limit: 8,
      minimumScore: 0.5,
    }))
  );
  const quick = searches.flatMap((result) =>
    result.status === "fulfilled" ? result.value : []
  );

  // Fuzzy descobre; somente candidatos determinísticos podem ser hidratados como autoridade.
  const deterministic = quick.filter((candidate) =>
    isDeterministicCandidate(medication, candidate)
  );
  if (!deterministic.length) return sameIdentity;

  const settled = await Promise.allSettled(
    deterministic.map(async (candidate) => {
      const hydrated = await supabaseMedicationCatalogProvider.hydrateQuickResult(candidate);
      if (!hydrated?.reference || !catalogReferenceUsableSTB(medication,hydrated.reference)) return null;
      const rank = referenceQuality(
        medication,
        hydrated.reference,
        hydrated.matchedText,
        hydrated.score
      );
      return { reference: hydrated.reference, ...rank };
    })
  );

  const ranked = settled
    .filter(
      (result): result is PromiseFulfilledResult<ResolvedReference> =>
        result.status === "fulfilled" && Boolean(result.value)
    )
    .map((result) => result.value)
    .sort((left, right) => right.quality - left.quality);
  if(persisted?.regulatoryIdentity){
    const review=catalogIdentityReviewSTB(medication,[persisted,...ranked.map(row=>row.reference)]);
    if(review){onReview?.(review);return null;}
    if(sameIdentity&&searches.every(row=>row.status==="fulfilled")&&settled.every(row=>row.status==="fulfilled"))onReview?.(null);
    return sameIdentity;
  }
  const selected=chooseUnambiguousCatalogReferenceSTB(ranked,persisted);
  // Diagnostics are based only on existing results. Never widen discovery,
  // replace a persisted identity, or treat an ambiguous reference as selected.
  if(selected)onReview?.(null);
  else{
    const review=catalogIdentityReviewSTB(medication,ranked.map(row=>row.reference));
    if(review)onReview?.(review);
    else if(searches.every(row=>row.status==="fulfilled")&&settled.every(row=>row.status==="fulfilled"))onReview?.(null);
  }
  return selected;
}

function referenceIsFresh(entry: PersistedReference, signature: string | null): boolean {
  // Quando o manifesto está disponível, snapshots sem assinatura também precisam revalidar.
  const sameCatalog = !signature || entry.catalogSignature === signature;
  // Missing class evidence is a data/retrieval gap, not a thirty-day negative cache.
  const ttl = entry.reference.identitySources===undefined || entry.reference.ingredientEvidence===undefined ? 0 : entry.reference.regulatoryRules?.length&&entry.reference.activeIngredients?.length&&entry.reference.presentations?.length ? REFERENCE_TTL_MS : MANIFEST_TTL_MS;
  return sameCatalog && Date.now() - entry.resolvedAt < ttl;
}

function persistKnownReference(
  medication: Medicamento,
  entry: PersistedReference
): void {
  const current = snapshotReference(medication);
  if (current && current.catalogSignature === entry.catalogSignature && JSON.stringify(current.reference)===JSON.stringify(entry.reference)) return;
  if(current&&!canRefreshSavedCatalogReference(current.reference,entry.reference))return;
  if(medication.catalog_snapshot?.selection==='user_confirmed'&&current?.reference.id!==entry.reference.id)return;
  void persistMedicationCatalogSnapshot(
    medication.id || "",
    medication.person_id,
    {
      schema: 1,
      lookup_key: entry.lookupKey,
      catalog_signature: entry.catalogSignature,
      resolved_at: new Date(entry.resolvedAt || Date.now()).toISOString(),
      quality: entry.quality,
      match_kind: entry.matchKind,
      ...(medication.catalog_snapshot?.selection==='user_confirmed'?{selection:'user_confirmed' as const}:{}),
      reference: entry.reference,
    },
    catalogScopeSTB(medication), medication.catalog_snapshot ? JSON.stringify(medication.catalog_snapshot) : ""
  ).catch(()=>{ /* keep the durable original; retry on the existing refresh cycle */ });
}

async function ensureReference(
  medication: Medicamento,
  signature: string | null
): Promise<MedicationReference | null> {
  const key = lookupKeyFor(medication);
  if (!key) return null;
  const cacheKey = catalogCacheKeyFor(medication);
  const current = loadCache();
  const known = knownReference(medication);
  if (known) current.entries[cacheKey] = known;
  const needsLegacyIdentityReview=Boolean(known&&medication.catalog_snapshot?.selection!=="user_confirmed"&&(!known.reference.activeIngredients?.length||!known.reference.ingredientEvidence?.length||!known.reference.presentations?.length));
  if (known && !needsLegacyIdentityReview && referenceIsFresh(known, signature)) {
    persistKnownReference(medication, known);
    return known.reference;
  }
  if (current.retryAfter[cacheKey] && current.retryAfter[cacheKey] > Date.now()) {
    return known?.reference || null;
  }
  const running = inflight.get(cacheKey);
  if (running) return running;

  const epoch=selectionEpochs.get(cacheKey)??0;
  const request = (async () => {
    try {
      let review:CatalogIdentityReviewSTB|null|undefined;
      const resolved = await resolveBestReference(medication,value=>{review=value;});
      if((selectionEpochs.get(cacheKey)??0)!==epoch)return loadCache().entries[cacheKey]?.reference??null;
      if(review!==undefined){
        const target=loadCache(),prior=target.identityReviews[cacheKey];
        if(review)target.identityReviews[cacheKey]=review;else delete target.identityReviews[cacheKey];
        if(JSON.stringify(prior??null)!==JSON.stringify(review)){persistCache();emit();}
      }
      if (!resolved) {
        // An established diagnostic is not a transport failure; recheck on
        // manifest change/edit or the bounded manifest TTL, avoiding repeated discovery.
        loadCache().retryAfter[cacheKey] = Date.now() + (review!==undefined?MANIFEST_TTL_MS:RETRY_TTL_MS);
        persistCache();
        return known?.reference || null;
      }

      // Atualização atômica e monotônica: nem uma nova versão do catálogo pode
      // rebaixar uma verdade regulatória confirmada para um candidato sem regra.
      const prior = loadCache().entries[cacheKey];
      const previous = prior && catalogReferenceUsableSTB(medication,prior.reference) ? prior : undefined;
      const previousVerified = previous
        ? resolveMedicationRegulatoryVisual(medication, previous.reference).verified
        : false;
      const resolvedVerified = resolveMedicationRegulatoryVisual(
        medication,
        resolved.reference
      ).verified;
      const catalogChanged = previous?.catalogSignature !== signature;
      const preservesAuthority = (!previousVerified || resolvedVerified) && (!previous || !catalogPreserveIngredientEvidenceSTB(previous.reference,resolved.reference));
      const pinned=medication.catalog_snapshot?.selection==='user_confirmed'?snapshotReference(medication):null;
      const mayReplace = (medication.catalog_snapshot?.selection!=="user_confirmed"||Boolean(pinned&&canRefreshSavedCatalogReference(pinned.reference,resolved.reference))) && (!previous||canRefreshSavedCatalogReference(previous.reference,resolved.reference)) &&
        (!previous || (preservesAuthority && (catalogChanged || resolved.quality >= previous.quality || (previous.reference.identitySources===undefined&&resolved.reference.identitySources!==undefined))));

      if (mayReplace) {
        const next: PersistedReference = {
          lookupKey: key,
          reference: resolved.reference,
          catalogSignature: signature,
          resolvedAt: Date.now(),
          quality: resolved.quality,
          matchKind: resolved.matchKind,
        };
        loadCache().entries[cacheKey] = next;
        if(needsLegacyIdentityReview)loadCache().retryAfter[cacheKey]=Date.now()+(review!==undefined?MANIFEST_TTL_MS:RETRY_TTL_MS);
        else delete loadCache().retryAfter[cacheKey];
        persistCache();
        emit();
        const snapshot: MedicationCatalogSnapshot = {
          schema: 1,
          lookup_key: key,
          catalog_signature: signature,
          resolved_at: new Date(next.resolvedAt).toISOString(),
          quality: next.quality,
          match_kind: next.matchKind,
          ...(pinned?{selection:'user_confirmed' as const}:{}),
          reference: next.reference,
        };
        void persistMedicationCatalogSnapshot(
          medication.id || "",
          medication.person_id,
          snapshot,
          catalogScopeSTB(medication), medication.catalog_snapshot ? JSON.stringify(medication.catalog_snapshot) : ""
        ).catch(()=>{ /* no ACK is inferred from a cache update */ });
        return resolved.reference;
      }
      loadCache().retryAfter[cacheKey] = Date.now() + RETRY_TTL_MS;
      persistCache();
      return previous?.reference??pinned?.reference??known?.reference??null;
    } catch {
      if((selectionEpochs.get(cacheKey)??0)!==epoch)return loadCache().entries[cacheKey]?.reference??null;
      loadCache().retryAfter[cacheKey] = Date.now() + RETRY_TTL_MS;
      persistCache();
      return known?.reference || null;
    } finally {
      inflight.delete(cacheKey);
    }
  })();

  inflight.set(cacheKey, request);
  return request;
}

async function ensureMedicationBatch(medications: Medicamento[]): Promise<void> {
  const signature = await refreshCatalogManifest();
  const unique = new Map<string, Medicamento>();
  for (const medication of medications) {
    const key = catalogCacheKeyFor(medication);
    if (lookupKeyFor(medication) && medication.id) unique.set(key, medication);
  }
  await Promise.allSettled(
    [...unique.values()].map((medication) => ensureReference(medication, signature))
  );
}

export type MedicationCatalogIdentity = {
  activeIngredient: string | null;
  activeIngredients: string[];
  canonicalName: string | null;
  sourceLabel: string | null;
  authorityState: MedicationCatalogAuthorityState;
  authorityLabel: string;
  authorityDetail: string;
  /** UI-only: ambiguity is not an official classification. */
  regulatoryNeedsReview: boolean;
  referenceType: "product" | "substance" | null;
  registrationNumber: string | null;
  manufacturer: string | null;
  presentationCount: number;
  referenceReview?:CatalogIdentityReviewSTB;
  referenceEvidenceIncomplete?:boolean;
};

/** MED-06: surface an evidence conflict; never rewrite the Details regulator. */
function regulatoryReviewReasonsMED04(medication: Medicamento, reference: MedicationReference | null): string[] {
  if (!reference) return [];
  const reasons: string[] = [];
  const identity = catalogAuthorityForMedicationSTB(medication, reference);
  if (identity.state === "possible_divergence") reasons.push("identity-divergence");
  const rules = reference.regulatoryRules || [];
  if (!rules.length) return reasons;
  const isOfficial = (source: { authority?: string }) =>
    source.authority === "anvisa" || source.authority === "ministerio_saude";
  if (!rules.every(rule => rule.sources?.some(isOfficial))) reasons.push("source-review");
  if (reference.regulatoryIdentity?.referenceType === "substance") reasons.push("substance-scope");
  if (!resolveMedicationRegulatoryVisual(medication, reference).verified) reasons.push("applicability-review");
  // Explicit presentation contradictions cannot be presented as unambiguous facts.
  const tokens = (value: unknown) => [...String(value || "").toLowerCase()
    .replace(/,/g, ".").matchAll(/\d+(?:\.\d+)?\s*(?:mcg\/ml|mg\/ml|ui\/ml|mcg|mg|g|ml|ui|%)/g)]
    .map(match => match[0].replace(/\s+/g, ""));
  const registered = tokens(medication.dosagem);
  const candidates = (reference.presentations || []).map(item =>
    tokens(`${item.label} ${item.value ?? ""} ${item.unit ?? ""}`)
  ).filter(values => values.length);
  if (registered.length && candidates.length &&
    !candidates.some(values => registered.every(token => values.includes(token)))) reasons.push("strength-review");
  if (catalogPresentationFitSTB(medication,reference) !== "match") reasons.push("presentation-review");
  return reasons;
}

function regulatoryNeedsReviewMED04(medication: Medicamento, reference: MedicationReference | null): boolean {
  return regulatoryReviewReasonsMED04(medication, reference).length > 0;
}

function identityFor(medication: Medicamento, reference: MedicationReference | null): MedicationCatalogIdentity {
  const authority = catalogAuthorityForMedicationSTB(medication, reference);
  const persisted = snapshotReference(medication)?.reference || null;
  const savedAuthority = persisted ? catalogAuthorityForMedicationSTB(medication, persisted) : null;
  const sameVerifiedProduct = Boolean(persisted && medication.catalog_snapshot?.match_kind === "exact" &&
    savedAuthority?.state === "confirmed" &&
    (!reference || normalizeMedicationText(reference.canonicalName) === normalizeMedicationText(persisted.canonicalName)) &&
    (authority.state === "confirmed" || authority.state === "unvalidated"));
  // A divergent catalog match cannot assert a medication ingredient.
  // Keep a persisted, still-confirmed exact identity for the offline case.
  const displayIngredients = (authority.state === "confirmed" || authority.state === "compatible") && authority.activeIngredients.length
    ? authority.activeIngredients
    : sameVerifiedProduct ? savedAuthority?.activeIngredients || [] : [];
  return {
    activeIngredient: displayIngredients[0] || null,
    activeIngredients: displayIngredients,
    canonicalName: reference?.canonicalName || null,
    sourceLabel: authority.sourceLabel,
    authorityState: authority.state,
    authorityLabel: authority.label,
    authorityDetail: authority.detail,
    regulatoryNeedsReview: regulatoryNeedsReviewMED04(medication, reference),
    referenceType: authority.referenceType,
    registrationNumber: authority.registrationNumber,
    manufacturer: authority.manufacturer,
    presentationCount: authority.presentationCount,
  };
}

export function useMedicationCatalogProfiles(medications: Medicamento[], allowRefresh = true): {
  regulatoryProfiles: Record<string, MedicationRegulatoryVisual>;
  catalogIdentities: Record<string, MedicationCatalogIdentity>;
} {
  const latestMedications = useRef(medications);
  latestMedications.current = medications;
  const collectionSignature = medications.map(medicationFingerprint).sort().join("::");
  const state = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    if (!allowRefresh) return;
    void ensureMedicationBatch(latestMedications.current);
    const refresh = window.setInterval(() => void ensureMedicationBatch(latestMedications.current), RETRY_TTL_MS);
    return () => window.clearInterval(refresh);
  }, [collectionSignature, allowRefresh]);

  return useMemo(() => {
    const regulatoryProfiles: Record<string, MedicationRegulatoryVisual> = {};
    const catalogIdentities: Record<string, MedicationCatalogIdentity> = {};
    // Evita mismatch de hidratação: o snapshot persistente entra assim que
    // useSyncExternalStore conclui a ponte cliente, antes da revalidação remota.
    const current = state === serverSnapshot ? emptyCache() : loadCache();

    for (const medication of medications) {
      if (!medication.id) continue;
      const reference = knownReference(medication)?.reference || null;
      const baseIdentity = identityFor(medication, reference);
      const review=medication.catalog_snapshot?.selection!=="user_confirmed"?current.identityReviews[catalogCacheKeyFor(medication)]:undefined;
      const identity:MedicationCatalogIdentity=review?{
        ...baseIdentity,activeIngredient:null,activeIngredients:[],authorityState:"possible_divergence",authorityLabel:"Possível divergência",
        authorityDetail:"Há registros distintos para o mesmo nome; a identidade do cadastro não foi confirmada.",
        referenceReview:review,referenceEvidenceIncomplete:Boolean(reference&&(!reference.activeIngredients?.length||!reference.ingredientEvidence?.length||!reference.presentations?.length)),regulatoryNeedsReview:true,
      }:{...baseIdentity,referenceEvidenceIncomplete:Boolean(reference&&(!reference.activeIngredients?.length||!reference.presentations?.length))};
      // Ambiguous automatic identities remain durable historical evidence but
      // must not become confirmed applicability in a personal record.
      const regulatory = resolveMedicationRegulatoryVisual(medication, review?null:reference);
      const reviewReasons=review?["identity-divergence"]:regulatoryReviewReasonsMED04(medication, reference);
      const presentationExact=Boolean(reference&&catalogExactPresentationSTB(medication,reference));
      // Raw catalogue class is descriptive; every consumer of the profile
      // receives applicability-gated authority, including Hoje and Retiradas.
      const unconfirmed=regulatory.verified&&(!presentationExact||reviewReasons.length>0||identity.authorityState==='possible_divergence'||identity.authorityState==='unvalidated');
      const declared=unconfirmed?resolveMedicationRegulatoryVisual(medication,null):regulatory;
      regulatoryProfiles[medication.id] = {
        ...declared,
        ...(unconfirmed?{classEvidence:regulatory.classEvidence,verified:false}:{}),
        reviewReasons: unconfirmed&&!reviewReasons.includes('presentation-review')&&!presentationExact?[...reviewReasons,'presentation-review']:reviewReasons,
        referenceIdentity: identity.authorityState,
        identifiedIngredients: identity.activeIngredients,
      };
      catalogIdentities[medication.id] = identity;
    }

    return { regulatoryProfiles, catalogIdentities };
  }, [collectionSignature, state.revision]);
}

export function useMedicationRegulatoryProfiles(
  medications: Medicamento[]
): Record<string, MedicationRegulatoryVisual> {
  return useMedicationCatalogProfiles(medications).regulatoryProfiles;
}

export function useMedicationCatalogIdentities(
  medications: Medicamento[]
): Record<string, MedicationCatalogIdentity> {
  return useMedicationCatalogProfiles(medications).catalogIdentities;
}
