"use client";
import { operationFeedback } from "@/lib/user-operation-feedback";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { useAuth } from "@/hooks/useAuth";
import { useActivePersonId } from "@/hooks/useActivePersonId";
import { useSharedHealthIntelligence as useHealthIntelligence } from "@/contexts/HealthIntelligenceContext";
import { readScopedBrainV5Settings } from "@/lib/repositories/settings";
import { brainV5Key, brainV5MatchesCurrentEvaluation, brainV5Counters, brainV5DecisionBrief, brainV5Journeys, rankBrainV5, type BrainV5Alert, type BrainV5Feedback, type BrainV5State } from "@/lib/health-intelligence/brain-v5";
import { brainV5AlertLedgerRepository as repo } from "@/lib/repositories/brainV5AlertLedger";
import { projectBrainEvidenceContext } from "@/lib/health-intelligence/brain-evidence-context";
import {brainContextTitle} from "@/lib/health-intelligence/brain-context-title";
import { buildBrainPortfolio } from "@/lib/health-intelligence/brain-portfolio";
import { calibrateBrain } from "@/lib/health-intelligence/brain-calibration";
import { buildMedicationSafetyCoverage } from "@/lib/health-intelligence/medication-safety-coverage";
import { buildCareEpisodesFromLedger } from "@/lib/health-intelligence/care-episodes";
import { buildCareCrossCorrelations } from "@/lib/health-intelligence/care-cross-correlation";
import { getLocalTodayISO } from "@/lib/health-utils";
import { buildPatternTimelineM113 } from "@/lib/health-intelligence/pattern-timeline-m113";
export function useBrainV5Alerts() {
  const { user } = useAuth();
  const { activePersonId } = useActivePersonId();
  const health = useHealthIntelligence({ includeAudit: false });
  const [error, setError] = useState<string | null>(null);
  const settings = useLiveQuery(async () => user?.id ? readScopedBrainV5Settings(user.id) : undefined, [user?.id]) as ({ user_id?: string; brain_v5_alert_ledger?: BrainV5Alert[] } | undefined);
  const stored = useMemo(() => settings?.user_id === user?.id && Array.isArray(settings?.brain_v5_alert_ledger) ? settings!.brain_v5_alert_ledger! : [], [settings, user?.id]);
  const scoped = useMemo(() => activePersonId ? stored.filter((item) => item.person_id === activePersonId) : [], [stored, activePersonId]);
  useEffect(() => {
    if (!user?.id || !activePersonId || health.isLoading || health.error || health.context?.personId !== activePersonId || health.context?.userId !== user.id) return;
    let cancelled = false;
    repo.reconcile(user.id, activePersonId, health.insights)
      .then(() => { if (!cancelled) setError(null); })
      .catch((reason: unknown) => { if (!cancelled) setError(operationFeedback(reason, "Não foi possível atualizar a memória")); });
    return () => { cancelled = true; };
  }, [user?.id, activePersonId, health.isLoading, health.error, health.context?.personId, health.context?.userId, health.insights, stored]);
  const perform = useCallback(async (action: () => Promise<BrainV5Alert[]>) => {
    try { const result = await action(); setError(null); return result; }
    catch (reason) { setError(operationFeedback(reason, "Não foi possível salvar sua resposta")); return []; }
  }, []);
  const contextTitle=useCallback((alert:BrainV5Alert)=>brainContextTitle(alert,health.context,user?.id,activePersonId),[health.context,user?.id,activePersonId]);
  // A re-evaluation is the actual computation of the shared engine, not a render
  // timestamp, ledger update or assumed review of external sources.
  const evaluatedKeys = useMemo(() => new Map(activePersonId ? health.insights.map(i=>[brainV5Key(activePersonId,i),i] as const) : []),[health.insights,activePersonId]);
  const evidenceContext = useCallback((alert: BrainV5Alert, asOf: string) =>
    health.isLoading || health.error ? null : projectBrainEvidenceContext(alert, { userId: user?.id, personId: activePersonId }, health.context, asOf,
      evaluatedKeys.has(alert.key) && brainV5MatchesCurrentEvaluation(alert,evaluatedKeys.get(alert.key)!) ? health.evaluatedAt ?? undefined : undefined),
    [health.context, health.isLoading, health.error, health.evaluatedAt, evaluatedKeys, user?.id, activePersonId]);
  const ranked = useMemo(() => rankBrainV5(scoped), [scoped]);
  const brief = useMemo(() => brainV5DecisionBrief(scoped), [scoped]);
  const journeys = useMemo(() => brainV5Journeys(scoped), [scoped]);
  const portfolio = useMemo(() => buildBrainPortfolio(scoped), [scoped]);
  const calibration = useMemo(() => calibrateBrain(scoped), [scoped]);
  const safetyCoverage = useMemo(() => health.context && health.context.userId===user?.id && health.context.personId===activePersonId && !health.isLoading && !health.error ? buildMedicationSafetyCoverage(health.context) : null, [health.context,user?.id,activePersonId,health.isLoading,health.error]);
  // M96: read-only grouping of persisted V5 signals; no new DB reads or writes.
  const careEpisodes = useMemo(() => health.context?.personId === activePersonId &&
    health.context?.userId === user?.id && !health.error && !health.isLoading
    ? buildCareEpisodesFromLedger(health.context, scoped) : [],
    [health.context, scoped, activePersonId, user?.id, health.error, health.isLoading]);
  // M97: cross-domain documentary observations; no extra DB read, medical write or new V5 alert.
  const careCorrelations = useMemo(() => health.context?.personId === activePersonId &&
    health.context?.userId === user?.id && !health.error && !health.isLoading
    ? buildCareCrossCorrelations(health.context, health.context.hoje || getLocalTodayISO()) : [],
    [health.context, activePersonId, user?.id, health.error, health.isLoading]);
  // M113: same authenticated snapshot; no extra Dexie reads, writes or notifications.
  const patternTimeline = useMemo(() => health.context?.personId === activePersonId &&
    health.context.userId === user?.id && !health.error && !health.isLoading
    ? buildPatternTimelineM113(health.context) : null,
    [health.context, activePersonId, user?.id, health.error, health.isLoading]);
  const feedback = useCallback((key: string, value: BrainV5Feedback) => user?.id && activePersonId ? perform(() => repo.feedback(user.id, activePersonId, key, value)) : Promise.resolve([]), [user?.id, activePersonId, perform]);
  const state = useCallback((key: string, value: BrainV5State) => user?.id && activePersonId ? perform(() => repo.state(user.id, activePersonId, key, value)) : Promise.resolve([]), [user?.id, activePersonId, perform]);
  const seen = useCallback((key: string) => user?.id && activePersonId ? perform(() => repo.markSeen(user.id, activePersonId, key)) : Promise.resolve([]), [user?.id, activePersonId, perform]);
  const feedbackMany = useCallback((keys: readonly string[], value: BrainV5Feedback) => user?.id && activePersonId ? perform(() => repo.feedbackMany(user.id, activePersonId, keys, value)) : Promise.resolve([]), [user?.id, activePersonId, perform]);
  const stateMany = useCallback((keys: readonly string[], value: BrainV5State) => user?.id && activePersonId ? perform(() => repo.stateMany(user.id, activePersonId, keys, value)) : Promise.resolve([]), [user?.id, activePersonId, perform]);
  const seenMany = useCallback((keys: readonly string[]) => user?.id && activePersonId ? perform(() => repo.markSeenMany(user.id, activePersonId, keys)) : Promise.resolve([]), [user?.id, activePersonId, perform]);
  const snoozeMany = useCallback((keys: readonly string[], until: string) => user?.id && activePersonId ? perform(() => repo.snoozeMany(user.id, activePersonId, keys, until)) : Promise.resolve([]), [user?.id, activePersonId, perform]);
  return { scopeKey: user?.id && activePersonId ? JSON.stringify([user.id, activePersonId]) : null, records: scoped, contextTitle, evidenceContext, ranked, journeys, portfolio, calibration, safetyCoverage, careEpisodes, careCorrelations, patternTimeline, brief, counters: brainV5Counters(scoped), feedback, feedbackMany, state, stateMany, seen, seenMany, snoozeMany, error: error || health.error,
    isLoading: health.isLoading || Boolean(user?.id && settings === undefined) };
}
