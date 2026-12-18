// hooks/useHealthIntelligence.ts
"use client";

import { operationFeedback } from "@/lib/user-operation-feedback";
import {
  useMemo, useEffect, useState,
} from "react";
import { useNotificationRecoveryM99P2 } from "@/hooks/useNotificationRecoveryM99P2";
import { nextBrainEvaluationAt } from "@/lib/health-intelligence/live-evaluation-clock";

import {
  useLiveQuery,
} from "dexie-react-hooks";

import {
  useActivePersonId,
} from "@/hooks/useActivePersonId";

import {
  gerarInsightsSaude,
  validarHealthInsightContext,
} from "@/lib/health-insights";

import { useLocalDay } from "@/hooks/useLocalDay";

import {
  loadHealthInsightContext,
} from "@/lib/health-intelligence/context";

import {
  selectHealthHighlights,
} from "@/lib/health-intelligence/select-highlights";

import {
  buildBrainV4Snapshot,
  replayBrainV4,
} from "@/lib/health-intelligence/brain-v4";

import {
  selectContextualHealthInsights,
  type HealthInsightEntityType,
} from "@/lib/health-intelligence/contextual";

export type HealthIntelligenceSource = {
  key: string;
  label: string;
  count: number;
  hasData: boolean;
};

export type HealthIntelligenceMaturity = {
  score: number;
  label: string;
  sourcesWithData: number;
  totalSources: number;
  totalRecords: number;
  sources: HealthIntelligenceSource[];
};

import { useAuth } from "@/hooks/useAuth";
import { documentedDayCount } from "@/lib/health-intelligence/context-coverage";
import { useHealthExperienceFeedback, type SharedBrainSettingsRead } from "@/hooks/useHealthExperienceFeedback";
import { selectExperienceInsightsV4 } from "@/lib/health-intelligence/feedback-v4";
import { buildCareCommandSnapshot } from "@/lib/health-intelligence/care-command";

export function useHealthIntelligence(options: { includeAudit?: boolean;sharedBrainSettings?:SharedBrainSettingsRead } = {}) {
  const includeAudit = options.includeAudit !== false;
  const {
    activePersonId,
  } =
    useActivePersonId();

  const { user } = useAuth();

  const hoje = useLocalDay();
  const resumeRevision=useNotificationRecoveryM99P2();
  const [clockRevision,setClockRevision]=useState(0);

  /*
   * useLiveQuery observa todas as consultas Dexie executadas
   * pelo loader. Qualquer alteração relevante recalcula o
   * contexto e os padrões automaticamente.
   */
  const rawLoadedContext =
    useLiveQuery(
      () => {
        if (
          !activePersonId || !user?.id
        ) {
          return null;
        }

        return loadHealthInsightContext(activePersonId, hoje, user.id)
          .then(context => ({ userId: user.id, personId: activePersonId, day:hoje, context, error: null as string | null }))
          .catch((error: unknown) => ({ userId: user.id, personId: activePersonId, day:hoje, context: null, error: operationFeedback(error, "Não foi possível carregar o contexto") }));
      },
      [
        activePersonId,
        user?.id,
        hoje,
      ]
    );

  // HF01: coalesce rapid mid-batch Dexie emissions (150ms trailing settle on the
  // same scope) so heavy insight recalculations do not churn 5x mid-batch, while
  // scope changes and first loads apply immediately with zero stale cross-person state.
  const [loadedContext, setLoadedContext] = useState(rawLoadedContext);
  useEffect(() => {
    if (!rawLoadedContext || !user?.id || !activePersonId) {
      setLoadedContext(null);
      return;
    }
    const sameScope =
      loadedContext &&
      loadedContext.userId === rawLoadedContext.userId &&
      loadedContext.personId === rawLoadedContext.personId &&
      loadedContext.day === rawLoadedContext.day;
    if (!sameScope || loadedContext.error !== rawLoadedContext.error) {
      setLoadedContext(rawLoadedContext);
      return;
    }
    const timer = window.setTimeout(() => setLoadedContext(rawLoadedContext), 150);
    return () => window.clearTimeout(timer);
  }, [rawLoadedContext, user?.id, activePersonId, hoje]);

  // Dexie can retain the previous value while a new subscription loads.
  const context = loadedContext && loadedContext.userId === user?.id && loadedContext?.personId === activePersonId && loadedContext.day===hoje ? loadedContext.context : null;

  useEffect(()=>{
    if(!context)return;
    const now=Date.now(),next=nextBrainEvaluationAt(context,now);
    if(next===null)return;
    const timer=window.setTimeout(()=>setClockRevision(n=>n+1),Math.min(2147483647,Math.max(1,next-now)));
    return()=>window.clearTimeout(timer);
  },[context,resumeRevision,clockRevision]);
  const evaluation = useMemo(() => {
    if (!context) return { insights: [], evaluatedAt: null };
    const asOf=new Date();
    const insights = gerarInsightsSaude(context, {asOf});
    return { insights, evaluatedAt: asOf.toISOString() };
  }, [context,resumeRevision,clockRevision]);
  const { insights, evaluatedAt } = evaluation;

  const feedbackState = useHealthExperienceFeedback(activePersonId, insights,options.sharedBrainSettings);

  const careCommand = useMemo(
    () => context ? buildCareCommandSnapshot(context) : null,
    [context]
  );

  // VAULT_BRAIN_V4_SHADOW_CORE
  // O V4 observa o mesmo contexto e os mesmos Insights do motor estável.
  // Não substitui ranking, UI ou notificações nesta fase.
  const brainV4 =
    useMemo(
      () =>
        context && includeAudit
          ? buildBrainV4Snapshot(context, insights)
          : null,
      [context, insights, includeAudit]
    );

  const highlightCandidates =
    useMemo(
      () =>
        selectHealthHighlights(
          insights,
          {
            limit: Math.max(1, insights.length),
            minimumSample: 3,
          }
        ),
      [
        insights,
      ]
    );

  const highlights = useMemo(() => highlightCandidates.slice(0, 3), [highlightCandidates]);
  const experienceHighlights = useMemo(() => selectExperienceInsightsV4(highlightCandidates, feedbackState.feedback, 3), [highlightCandidates, feedbackState.feedback]);

  const validation =
    useMemo(
      () =>
        context
          ? validarHealthInsightContext(
              context
            )
          : null,
      [
        context,
      ]
    );

  const maturity =
    useMemo<
      HealthIntelligenceMaturity
    >(
      () => {
        const sources: HealthIntelligenceSource[] = [
          {
            key:
              "medicamentos",
            label:
              "Medicamentos",
            count:
              context?.medicamentos.length ??
              0,
            hasData:
              (context?.medicamentos.length ??
                0) >
              0,
          },
          {
            key:
              "doseLogs",
            label:
              "Registros de doses",
            count:
              context?.doseLogs.length ??
              0,
            hasData:
              (context?.doseLogs.length ??
                0) >
              0,
          },
          {
            key:
              "renovacoes",
            label:
              "Renovações e aquisições",
            count:
              context?.renovacoes.length ??
              0,
            hasData:
              (context?.renovacoes.length ??
                0) >
              0,
          },
          {
            key:
              "tratamentos",
            label:
              "Tratamentos",
            count:
              context?.tratamentos.length ??
              0,
            hasData:
              (context?.tratamentos.length ??
                0) >
              0,
          },
          {
            key:
              "registrosSaude",
            label:
              "Registros de saúde",
            count:
              context?.registrosSaude.length ??
              0,
            hasData:
              (context?.registrosSaude.length ??
                0) >
              0,
          },
          {
            key:
              "consultas",
            label:
              "Consultas",
            count:
              context?.consultas.length ??
              0,
            hasData:
              (context?.consultas.length ??
                0) >
              0,
          },
          {
            key:
              "exames",
            label:
              "Exames",
            count:
              context?.exames.length ??
              0,
            hasData:
              (context?.exames.length ??
                0) >
              0,
          },
          {
            key:
              "cirurgias",
            label:
              "Cirurgias",
            count:
              context?.cirurgias.length ??
              0,
            hasData:
              (context?.cirurgias.length ??
                0) >
              0,
          },
          {
            key:
              "cids",
            label:
              "CIDs",
            count:
              context?.cids.length ??
              0,
            hasData:
              (context?.cids.length ??
                0) >
              0,
          },
          {
            key:
              "documentos",
            label:
              "Documentos de saúde",
            count:
              context?.documentos.length ??
              0,
            hasData:
              (context?.documentos.length ??
                0) >
              0,
          },
          {
            key:
              "retiradas",
            label:
              "Retiradas",
            count:
              context?.retiradas.length ??
              0,
            hasData:
              (context?.retiradas.length ??
                0) >
              0,
          },
        ];

        const sourcesWithData =
          sources.filter(
            (source) =>
              source.hasData
          ).length;

        const totalRecords =
          sources.reduce(
            (
              total,
              source
            ) =>
              total +
              source.count,
            0
          );

        if (
          !context
        ) {
          return {
            score: 0,
            label:
              "Aguardando histórico",
            sourcesWithData,
            totalSources:
              sources.length,
            totalRecords,
            sources,
          };
        }

        /*
         * Índice de maturidade do contexto, não da saúde.
         *
         * Mede apenas variedade, volume e capacidade atual de
         * produzir padrões. Nunca representa diagnóstico.
         */
        const coverage =
          sources.length >
          0
            ? sourcesWithData /
              sources.length
            : 0;

        const volume =
          Math.min(
            totalRecords /
              100,
            1
          );

        // VAULT_HEALTH_MATURITY_V55
        // Maturidade mede cobertura do histórico, não quantidade de alertas.
        const temporalCoverage = Math.min(documentedDayCount([...new Set((context?.doseLogs ?? []).map(item => item.data))], [...new Set((context?.registrosSaude ?? []).map(item => item.data))]) / 30, 1);
        const score = Math.min(100, Math.round(coverage * 55 + volume * 25 + temporalCoverage * 20));

        const label =
          score <
          25
            ? "Começando a aprender"
            : score <
                55
              ? "Construindo padrões"
              : score <
                  80
                ? "Contexto consistente"
                : "Contexto maduro";

        return {
          score,
          label,
          sourcesWithData,
          totalSources:
            sources.length,
          totalRecords,
          sources,
        };
      },
      [
        context,
      ]
    );

  // VAULT_HEALTH_CONTEXT_API_V57
  const error=loadedContext&&loadedContext.userId===user?.id&&loadedContext.personId===activePersonId?loadedContext.error:null;
  const isLoading=Boolean(activePersonId)&&Boolean(user?.id)&&(loadedContext===undefined||loadedContext?.userId!==user?.id||loadedContext?.personId!==activePersonId||loadedContext?.day!==hoje);
  const hasPerson=Boolean(activePersonId);
  // Memoize the public snapshot, not clinical evidence. A provider-only
  // render must not make every consumer repeat its contextual projection.
  return useMemo(()=>({
    context:context??null,insights,evaluatedAt,highlights,experienceHighlights,
    experienceFeedback:feedbackState.feedback,sendExperienceFeedback:feedbackState.sendFeedback,
    brainV4,careCommand,
    replayBrainV4:(days=90,stepDays=7)=>context?replayBrainV4(context,days,stepDays):[],
    getInsightsForEntity:(entityType:HealthInsightEntityType,entityId?:string|null,limit=3)=>
      context&&context.userId===user?.id&&context.personId===activePersonId?selectContextualHealthInsights(insights,entityType,entityId,limit,context):[],
    validation,maturity,error,isLoading,hasPerson,
  }),[context,insights,evaluatedAt,highlights,experienceHighlights,feedbackState.feedback,feedbackState.sendFeedback,brainV4,careCommand,user?.id,activePersonId,validation,maturity,error,isLoading,hasPerson]);
}
