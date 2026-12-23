"use client";
import {ExperiencePreferencesProvider} from "@/components/ExperiencePreferencesProvider";
import { VaultStartupState,VaultEntrySuspense } from "@/components/SplashScreen";
import { CardListSkeleton } from "@/components/loading/CardListSkeleton";
import dynamic from "next/dynamic";
import { ShieldCheck, Loader2, WifiOff, AlertCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { triggerHaptic } from "@/lib/haptics";
import { normalizeIa20Route, isVaultAuthEntryRoute } from "@/lib/navigation/ia20-root-navigation";
import { requestTopModalDismiss } from "@/hooks/useModalGuard";
import { closeTopContinuityOverlay, runTopRouteBackGuard } from "@/hooks/useVaultContinuity";
import { normalizeVaultHref, popContextualBack, readContinuityResumeTarget, recordRouteTransition } from "@/lib/navigation/vault-continuity";
import {TreatmentIdentityProviderR03} from "@/components/saude/TreatmentIdentityR03";
import {VaultAdaptiveFooterR03} from "@/components/VaultAdaptiveFooterR03";
const ContextualHelp = dynamic(() => import("@/components/help/ContextualHelp").then(module => module.ContextualHelp));
import {ContextualSearchHost} from "@/components/health-intelligence/ContextualSearchHost";
import { isVaultNative } from "@/lib/native-runtime";
import { resolveDoseNotificationDestination, shouldSignalPendingDosesInPlace } from "@/lib/notification-dose-navigation";
import { resolveHealthEventDestination, isSafeVaultNotificationRoute } from "@/lib/health-reminders/event-navigation";
// components/Providers.tsx

import {
  Suspense,
  useEffect,
  useRef,
  useState,
} from "react";

import {
  usePathname,
  useRouter,
} from "next/navigation";

import {
  Capacitor,
} from "@capacitor/core";

import {
  App,
} from "@capacitor/app";

import {
  StatusBar,
  Style,
} from "@capacitor/status-bar";

import {
  useSyncQueue,
} from "@/hooks/useSyncQueue";

import {
  useAuth,
} from "@/hooks/useAuth";

import {
  useNotifications,
} from "@/hooks/useNotifications";

import {
  useSentry,
} from "@/hooks/useSentry";

import {
  useDoseNotificationActions,
} from "@/hooks/useDoseNotificationActions";

import {
  useSupabaseRealtime,
} from "@/hooks/useSupabaseRealtime";

import {
  useActivePersonId,
} from "@/hooks/useActivePersonId";

import {
  BottomNav,
} from "./BottomNav";

import {
  ErrorBoundary,
} from "./ErrorBoundary";

import {
  pullAllData,
} from "@/lib/sync/pull";
import { refreshRecentCloudDoses } from "@/lib/sync/recent-dose-refresh";
import { getPullFailureMessage } from "@/lib/sync/diagnostics";

import {
  runVaultPullSingleFlight,
} from "@/lib/sync/coordinator";

import {
  getVaultSyncRuntime,
  setVaultSyncRuntime,
  setVaultSyncRuntimeOwner,
} from "@/lib/sync/runtime-status";

import {
  db,
} from "@/lib/db";

import { HealthReminderReconciler } from "@/components/HealthReminderReconciler";
import { RehabM5NotificationReconciler } from "@/components/saude/RehabM5NotificationReconciler";
import { clearClinicalCacheM3 } from "@/lib/clinical-exams-m3/cache";
import { InsightNotificationReconciler } from "@/components/InsightNotificationReconciler";
import { DoseNotificationReconciler } from "@/components/DoseNotificationReconciler";
import { useLiveQuery } from "dexie-react-hooks";
import { runAfterVaultBiometricUnlock } from "@/lib/notification-navigation";
import { HealthConnectRuntime } from "@/components/saude/HealthConnectRuntime";
import { GlobalSyncIssueAlert } from "@/components/GlobalSyncIssueAlert";
import { VaultUpdateReconciler } from "@/components/updates/VaultUpdateReconciler";
import { openVaultUpdateDestinationM117 } from "@/lib/updates/update-navigation-m117";

import { resolveMedicationStockReview } from "@/lib/medication-availability";
import { HealthIntelligenceProvider } from "@/contexts/HealthIntelligenceContext";
import {NotificationInboxObserver} from "@/components/notifications/NotificationInboxObserver";
import { ContextualNotificationEntry } from "@/components/notifications/ContextualNotificationEntry";
import { parseContextualNotificationIntent, type ContextualNotificationIntent } from "@/lib/health-intelligence/contextual-notification-entry";
import { cancelForeignContextualNotifications } from "@/lib/notification-reconciliation";

// ============================================================
// NOTIFICATION ACTION DATA
// ============================================================

interface NotificationActionData {
  medicamentoIds?: string[];
  type?:
    string;

  horario?:
    string;

  docId?:
    string;

  medicamentoId?:
    string;

  actionId?:
    string;

  personId?:
    string;

  targetRoute?:
    string;
  userId?: string;
  eventKind?: string;
  eventId?: string;
  eventIds?: string[];
  eventDate?: string;

  reminderId?:
    string;

  insightId?:
    string;
  carePlanItemId?: string;

  vaultHealthEvent?:
    boolean;

  vaultHealthInsight?:
    boolean;

  vaultCarePlan?:
    boolean;
}

function getNotificationActionData(
  value:
    unknown
): NotificationActionData {
  if (
    !value ||
    typeof value !==
      "object"
  ) {
    return {};
  }

  const record =
    value as Record<
      string,
      unknown
    >;

  return {
    type:
      typeof record.type ===
      "string"
        ? record.type
        : undefined,

    // Keep only an exact 24-hour clock value from the notification payload.
    horario:
      typeof record.horario === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(record.horario)
        ? record.horario
        : undefined,

    docId:
      typeof record.docId ===
      "string"
        ? record.docId
        : undefined,

    medicamentoId:
      typeof record.medicamentoId ===
      "string"
        ? record.medicamentoId
        : undefined,

    medicamentoIds: Array.isArray(record.medicamentoIds) ? record.medicamentoIds.filter((id): id is string => typeof id === "string" && Boolean(id.trim())) : undefined,

    actionId:
      typeof record.actionId ===
      "string"
        ? record.actionId
        : undefined,

    personId:
      typeof record.personId === "string"
        ? record.personId
        : undefined,

    targetRoute:
      typeof record.targetRoute === "string"
        ? record.targetRoute
        : undefined,
    userId: typeof record.userId === "string" ? record.userId : undefined,
    eventKind: typeof record.eventKind === "string" ? record.eventKind : undefined,
    eventId: typeof record.eventId === "string" ? record.eventId : undefined,
    eventDate: typeof record.eventDate === "string" ? record.eventDate : undefined,
    eventIds: Array.isArray(record.eventIds)
      ? record.eventIds.filter((id): id is string => typeof id === "string") : undefined,

    reminderId:
      typeof record.reminderId === "string"
        ? record.reminderId
        : undefined,

    insightId:
      typeof record.insightId === "string"
        ? record.insightId
        : undefined,

    carePlanItemId: typeof record.carePlanItemId === "string" ? record.carePlanItemId : undefined,
    vaultHealthEvent:
      record.vaultHealthEvent === true,

    vaultHealthInsight:
      record.vaultHealthInsight === true,

    vaultCarePlan:
      record.vaultCarePlan === true,
  };
}

// ============================================================
// PROVIDERS
// ============================================================

export function Providers({
  children,
}: {
  children:
    React.ReactNode;
}) {
  const pathname = normalizeIa20Route(usePathname());
  const isAuthEntry = isVaultAuthEntryRoute(pathname);
  const isOnboarding = pathname === "/onboarding";

  const router =
    useRouter();

  const {
    user,
    loading,
  } =
    useAuth();

  // M3 cache lifecycle: native app-private bytes are purged upon logout or account switch.
  // Never purge during auth hydration; no clinical rows are deleted.
  useEffect(() => {
    if (loading || typeof window==='undefined') return;
    const current=user?.id||'';
    let prior='';
    try{prior=window.localStorage.getItem('vault:m3:clinical-cache-owner')||'';}catch{}
    if(!current || (prior && prior!==current)){
      void clearClinicalCacheM3().catch(()=>{/* only cache, never clinical data */});
    }
    try{
      if(current)window.localStorage.setItem('vault:m3:clinical-cache-owner',current);
      else window.localStorage.removeItem('vault:m3:clinical-cache-owner');
    }catch{}
  },[loading,user?.id]);

  const {
    activePersonId,
    changePerson,
    loading: activePersonLoading,
    persons,
  } =
    useActivePersonId();
  const notificationScopeRef=useRef({userId:user?.id,personId:activePersonId});
  notificationScopeRef.current={userId:user?.id,personId:activePersonId};
  const [contextualNotificationIntent,setContextualNotificationIntent]=useState<ContextualNotificationIntent|null>(null);
  // The root listener survives login/profile gates. Only scoped IDs are held in memory, never clinical text or a payload URL.
  useEffect(()=>{
    if(loading)return;
    if(user?.id) setContextualNotificationIntent(value=>value&&value.userId!==user.id?null:value);
    if(!isVaultNative())return;
    let cancelled=false;
    void cancelForeignContextualNotifications(user?.id,activePersonLoading?undefined:activePersonId??undefined,()=>!cancelled).catch(()=>undefined);
    return()=>{cancelled=true;};
  },[loading,user?.id,activePersonId,activePersonLoading]);

  const {
    handleNotificationAction,
  } =
    useNotifications();

  const {
    setUser,
    captureException,
  } =
    useSentry();

  const {
    processQueue,
    isOnline,
  } =
    useSyncQueue();

  // A conclusion from a previous authenticated owner cannot authorize onboarding.
  const [pullDoneOwner, setIsPullDone] = useState<string | null>(null);
  const isPullDone = Boolean(user?.id && pullDoneOwner === user.id);

  const [pullError, setPullError] = useState<string | null>(null);
  const [pullAttempt, setPullAttempt] = useState(0);
  const [slowPullOwner, setSlowPullOwner] = useState<string | null>(null);

  const hasPulledRef =
    useRef(
      false
    );

  const pullUserRef = useRef<string | null>(null);

  useDoseNotificationActions();

  // Dexie live queries retain the last result while dependency changes hydrate.
  // A zero from anonymous boot or another account is not proof of an empty Vault.
  const profileOwner = user?.id ?? null;
  const ownedPersonResult = useLiveQuery(async () => {
    if (!profileOwner) return undefined;
    const count = await db.persons.where("user_id").equals(profileOwner).count();
    return { owner: profileOwner, count, pullOwner: pullDoneOwner };
  }, [profileOwner, pullDoneOwner]);
  const ownedPersonCount = profileOwner && ownedPersonResult?.owner === profileOwner
    ? ownedPersonResult.count : undefined;
  // Dexie may still expose the pre-pull zero until the next live query settles.
  // Require a count observed after the same owner's completed pull before
  // opening first-profile creation; existing local profiles stay usable.
  const confirmedOwnerLookup = isPullDone && ownedPersonResult?.owner === profileOwner && ownedPersonResult?.pullOwner === profileOwner;

  const [profileGateReady, setProfileGateReady] = useState(false);
  const [profileGateOpen, setProfileGateOpen] = useState(false);
  const [profileGateBusy, setProfileGateBusy] = useState<string | null>(null);
  const settledUserRef = useRef<string | null>(null);
  const continuityScopeKey = user?.id ? `${user.id}:${activePersonId ?? "default"}` : "";
  const continuityScope = { userId: user?.id, personId: activePersonId ?? undefined };
  const prevHrefRef = useRef<string | null>(null);
  const bootResumedRef = useRef<string | null>(null);
  const pathnameRef = useRef(pathname);
  pathnameRef.current = pathname;
  const continuityScopeRef = useRef(continuityScope);
  continuityScopeRef.current = continuityScope;

  // VAULT_NOTIFICATION_IDLE_MOUNT_V91
  const [notificationReconcilersReady, setNotificationReconcilersReady] = useState(false);

  useEffect(() => {
    if (!user?.id || !activePersonId || !isVaultNative()) {
      setNotificationReconcilersReady(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setNotificationReconcilersReady(true);
    }, 900);

    return () => window.clearTimeout(timer);
  }, [user?.id, activePersonId]);

  useEffect(() => {
    if (!user?.id) {
      settledUserRef.current = null;
      setProfileGateReady(false);
      return;
    }
    if (activePersonLoading || ownedPersonCount === undefined) {
      if (settledUserRef.current !== user.id) {
        setProfileGateReady(false);
      }
      return;
    }

    const selectable = persons.filter((person) => Boolean(person.id));
    if (ownedPersonCount <= 1 || selectable.length <= 1) {
      setProfileGateOpen(false);
      settledUserRef.current = user.id;
      setProfileGateReady(true);
      return;
    }

    // V33: não reabrir o seletor só porque o WebView criou outra sessão.
    const key = `vault-profile-selected:${user.id}`;
    let selected = false;
    try {
      selected =
        localStorage.getItem(key) === "1" ||
        sessionStorage.getItem(key) === "1";
    } catch {}
    setProfileGateOpen(!selected);
    settledUserRef.current = user.id;
    setProfileGateReady(true);
  }, [user?.id, activePersonLoading, ownedPersonCount, persons]);

  useEffect(() => {
    if (!continuityScopeKey || typeof window === "undefined") return;
    const currentHref = normalizeVaultHref(`${pathname}${window.location.search || ""}`);
    recordRouteTransition(continuityScopeRef.current, prevHrefRef.current, currentHref);
    prevHrefRef.current = currentHref;
  }, [continuityScopeKey, pathname]);

  useEffect(() => {
    if (!user?.id || settledUserRef.current !== user.id || profileGateOpen || !ownedPersonCount || isOnboarding || isAuthEntry || pathname !== "/") return;
    if (bootResumedRef.current === continuityScopeKey) return;
    bootResumedRef.current = continuityScopeKey;
    const resumeTarget = readContinuityResumeTarget(continuityScopeRef.current, "/");
    if (resumeTarget && resumeTarget !== "/") {
      router.replace(resumeTarget);
    }
  }, [user?.id, profileGateOpen, ownedPersonCount, isOnboarding, isAuthEntry, pathname, continuityScopeKey, router]);

  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === "visible" && typeof window !== "undefined" && continuityScopeRef.current.userId) {
        const currentHref = normalizeVaultHref(`${pathnameRef.current || "/"}${window.location.search || ""}`);
        recordRouteTransition(continuityScopeRef.current, currentHref, currentHref);
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    if (!Capacitor.isNativePlatform() || Capacitor.getPlatform() !== "android") {
      return () => document.removeEventListener("visibilitychange", onVisibility);
    }
    let disposed = false;
    let backHandle: { remove: () => Promise<void> } | undefined;
    void App.addListener("backButton", () => {
      if (requestTopModalDismiss() || closeTopContinuityOverlay()) return;
      if (runTopRouteBackGuard()) return;
      const path = pathnameRef.current || "/";
      const search = typeof window !== "undefined" ? window.location.search || "" : "";
      const currentHref = normalizeVaultHref(`${path}${search}`);
      if (path === "/" || path === "/index.html") {
        void App.minimizeApp();
        return;
      }
      const explicitReturnTo = typeof window !== "undefined" ? new URLSearchParams(search).get("return_to") : null;
      const fallback = path.startsWith("/saude") ? "/saude/minha-saude" : path.startsWith("/inteligencia") ? "/inteligencia" : "/";
      const target = popContextualBack(
        continuityScopeRef.current,
        currentHref,
        explicitReturnTo,
        fallback
      );
      router.replace(target);
    }).then((listener) => {
      if (disposed) void listener.remove();
      else backHandle = listener;
    }).catch(() => {});
    return () => {
      disposed = true;
      document.removeEventListener("visibilitychange", onVisibility);
      if (backHandle) void backHandle.remove();
    };
  }, [router]);

  const selectOpeningProfile = async (personId: string) => {
    if (!user?.id || profileGateBusy) return;
    setProfileGateBusy(personId);
    try {
      await changePerson(personId);
      try {
        const key = `vault-profile-selected:${user.id}`;
        localStorage.setItem(key, "1");
        sessionStorage.setItem(key, "1");
      } catch {}
      setProfileGateOpen(false);
    } finally {
      setProfileGateBusy(null);
    }
  };

  /*
   * Mantém o canal Realtime ativo enquanto a árvore principal
   * do Vault estiver montada.
   */
  useSupabaseRealtime(user?.id);

  useEffect(() => {
    const nextUserId = user?.id || null;
    if (pullUserRef.current === nextUserId) return;
    pullUserRef.current = nextUserId;
    hasPulledRef.current = false;
    setIsPullDone(null);
    setPullError(null);
    setSlowPullOwner(null);
    setVaultSyncRuntimeOwner(nextUserId);
    setVaultSyncRuntime({ phase: "idle", error: null });
  }, [user?.id]);

  // ==========================================================
  // NATIVE / DEBUG BOOTSTRAP
  // ==========================================================

  useEffect(
    () => {
      if (
        typeof window !==
        "undefined"
      ) {
        (
          window as typeof window & {
            db?: typeof db;
          }
        ).db =
          db;
      }

      // V30.5:
      // Android System Bars pertencem exclusivamente à camada nativa.
      // O patch pós-cap-sync configura edge-to-edge, transparência
      // e contraste dos ícones. Não deixar o plugin JS sobrescrever
      // WindowInsetsController depois que a Activity iniciar.
      //
      // iOS continua usando @capacitor/status-bar.
      if (
        isVaultNative() &&
        Capacitor.getPlatform() !== "android"
      ) {
        const applyNativeSystemBars =
          async () => {
            try {
              // O WebView desenha por baixo da barra: sem faixa nativa
              // separada no topo.
              await StatusBar.setOverlaysWebView({
                overlay: true,
              });

              // Fundo escuro do Vault => ícones/textos claros.
              await StatusBar.setStyle({
                style: Style.Light,
              });

            } catch (error) {
              console.error(
                "Erro ao configurar StatusBar nativa:",
                error
              );
            }
          };

        void applyNativeSystemBars();

        const visibilityHandler = () => {
          if (document.visibilityState === "visible") {
            void applyNativeSystemBars();
          }
        };

        document.addEventListener(
          "visibilitychange",
          visibilityHandler
        );

        let appStateListener:
          | { remove: () => Promise<void> }
          | undefined;

        void App.addListener(
          "appStateChange",
          ({ isActive }) => {
            if (isActive) {
              void applyNativeSystemBars();
            }
          }
        ).then((listener) => {
          appStateListener = listener;
        });

        return () => {
          document.removeEventListener(
            "visibilitychange",
            visibilityHandler
          );

          if (appStateListener) {
            void appStateListener.remove();
          }
        };
      }
    },
    []
  );

  // ==========================================================
  // INITIAL PULL
  // ==========================================================

  useEffect(
    () => {
      if (
        !user ||
        loading ||
        ownedPersonCount === undefined ||
        !isOnline ||
        isPullDone ||
        hasPulledRef.current
      ) {
        return;
      }

      hasPulledRef.current =
        true;

      setPullError(null);
      setSlowPullOwner(null);
      setVaultSyncRuntime({ phase: "pulling", error: null });

      console.log(
        "Executando pullAllData unificado..."
      );

      // VAULT_PULL_AUTHORITATIVE_V50_1_2
      // VAULT_SYNC_BACKGROUND_V64
      // O pull completo continua autoritativo, porém não transforma uma
      // operação saudável e apenas demorada em falso erro visual. Após uma
      // janela curta, a atualização continua em segundo plano e o app segue
      // utilizável. Erro continua reservado para rejeição real do pull/push.
      let slowPullTimer: number | null =
        window.setTimeout(
          () => {
            slowPullTimer = null;
            if (pullUserRef.current !== user.id) return;
            console.info("Pull ainda ativo; continuando em segundo plano.");
            setSlowPullOwner(user.id);
            setVaultSyncRuntime({ phase: "background", error: null });
          },
          8_000
        );

      runVaultPullSingleFlight(
        user.id,
        () => pullAllData(user.id),
        ownedPersonCount === 0
      )
        .then(
          () => {
            if (pullUserRef.current !== user.id) return;
            console.log(
              "Pull concluído com sucesso."
            );

            // A successful Promise can still contain noncritical table errors.
            const partialPullIssue = getPullFailureMessage();
            if (partialPullIssue) setPullError(partialPullIssue);
            setIsPullDone(user.id);
          }
        )
        .catch(
          (
            error
          ) => {
            if (pullUserRef.current !== user.id) return;
            console.error(
              "Erro no pull:",
              error
            );

            hasPulledRef.current =
              false;

            const message = error instanceof Error ? error.message : "Não foi possível atualizar os dados da nuvem.";
            setPullError(message);
            setVaultSyncRuntime({ phase: "error", error: message });
          }
        )
        .finally(
          () => {
            if (pullUserRef.current === user.id) setSlowPullOwner(null);
            if (slowPullTimer !== null) {
              window.clearTimeout(slowPullTimer);
              slowPullTimer = null;
            }
          }
        );
    },
    [
      user,
      loading,
      isOnline,
      isPullDone,
      pullAttempt,
      ownedPersonCount,
    ]
  );

  // ==========================================================
  // PUSH QUEUE AFTER PULL
  // ==========================================================

  useEffect(
    () => {
      if (!isOnline || !user || !isPullDone) return;
      const activeUserId = user.id;
      void (async () => {
        setVaultSyncRuntime({ phase: "pushing", error: null }, activeUserId);
        console.log("Executando push da fila de sincronização...");
        try {
          const result = await processQueue();
          if (pullUserRef.current !== activeUserId) return;
          if (result.offline) {
            setVaultSyncRuntime({ phase: "idle", error: null }, activeUserId);
            return;
          }
          // VAULT_SYNC_TERMINAL_STATE_V50_1_1
          // result.failed é histórico de tentativas da execução, não o
          // estado terminal da fila.
          if (result.fatalError || result.permanentlyFailed > 0) {
            setVaultSyncRuntime({
              phase: "error",
              error: result.fatalError ||
                "Há itens que precisam de revisão na sincronização.",
            }, activeUserId);
            return;
          }

          if (result.remaining > 0) {
            // Itens em backoff continuam preservados na fila, mas o
            // processador desta rodada já terminou. Não manter a interface
            // fingindo que existe um envio ativo.
            setVaultSyncRuntime({ phase: "idle", error: null }, activeUserId);
            return;
          }

          const partialPullIssue = getPullFailureMessage();
          if (partialPullIssue) {
            setVaultSyncRuntime({ phase: "error", error: partialPullIssue }, activeUserId);
            return;
          }
          setVaultSyncRuntime({ phase: "synced", error: null }, activeUserId);
        } catch (error) {
          if (pullUserRef.current !== activeUserId) return;
          const message = error instanceof Error ? error.message : "Não foi possível concluir a sincronização.";
          console.error("Erro ao processar fila após o pull:", error);
          setVaultSyncRuntime({ phase: "error", error: message }, activeUserId);
        }
      })();
    },
    [isOnline, user, isPullDone, processQueue]
  );

  // ==========================================================
  // V234: atualização oportunista, não uma rotina manual ou polling pesado.
  // Apenas doses dos últimos 14 dias; 1 consulta por volta ao app (>90 s),
  // e no máximo uma conferência a cada 10 min enquanto permanece aberto.
  // ==========================================================
  useEffect(() => {
    if (!user?.id || !isOnline || !isPullDone) return;
    const userId = user.id;
    let alive = true;
    let lastAttempt = Date.now(); // boot completo já fez pull; evitar duplicidade.
    const refresh = () => {
      if (!alive || document.visibilityState !== "visible" || !navigator.onLine) return;
      const minInterval = getVaultSyncRuntime().phase === "error" ? 15_000 : 90_000;
      if (Date.now() - lastAttempt < minInterval) return;
      lastAttempt = Date.now();
      void refreshRecentCloudDoses(userId)
        .then(async () => {
          if (!alive) return;
          if (getVaultSyncRuntime().phase !== "error") return;
          if (getPullFailureMessage()) return;
          const rows = await db.syncQueue.toArray();
          const hasPendingOrFailed = rows.some((row) => row.payload.user_id === userId);
          if (!hasPendingOrFailed) {
            setVaultSyncRuntime({ phase: "synced", error: null }, userId);
          }
        })
        .catch((cause: unknown) => {
          if (!alive) return;
          const message = cause instanceof Error ? cause.message : "Não foi possível atualizar doses entre dispositivos.";
          console.warn("[Vault V234] Atualização de doses falhou:", message);
          setVaultSyncRuntime({ phase: "error", error: message });
        });
    };
    const onVisible = () => { if (document.visibilityState === "visible") refresh(); };
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(refresh, 10 * 60_000);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [user?.id, isOnline, isPullDone]);

  // ==========================================================
  // SENTRY USER
  // ==========================================================

  useEffect(
    () => {
      if (
        !user
      ) {
        return;
      }

      setUser({
        id:
          user.id,

        email:
          user.email ||
          undefined,

        name:
          user.user_metadata?.full_name ||
          user.email?.split(
            "@"
          )[
            0
          ],
      });
    },
    [
      user,
      setUser,
    ]
  );

  // ==========================================================
  // GLOBAL ERRORS
  // ==========================================================

  useEffect(
    () => {
      const errorHandler =
        (
          event:
            ErrorEvent
        ) => {
          captureException(
            event.error,
            {
              message:
                event.message,

              filename:
                event.filename,

              lineno:
                event.lineno,

              colno:
                event.colno,
            }
          );
        };

      const promiseRejectionHandler =
        (
          event:
            PromiseRejectionEvent
        ) => {
          captureException(
            event.reason,
            {
              type:
                "unhandledrejection",

              promise:
                event.promise,
            }
          );
        };

      window.addEventListener(
        "error",
        errorHandler
      );

      window.addEventListener(
        "unhandledrejection",
        promiseRejectionHandler
      );

      return () => {
        window.removeEventListener(
          "error",
          errorHandler
        );

        window.removeEventListener(
          "unhandledrejection",
          promiseRejectionHandler
        );
      };
    },
    [
      captureException,
    ]
  );

  // ==========================================================
  // AUTH CALLBACK MESSAGE
  // ==========================================================

  useEffect(
    () => {
      const handleMessage =
        (
          event:
            MessageEvent
        ) => {
          if (
            event.data ===
            "auth-success"
          ) {
            window.location.reload();
          }
        };

      window.addEventListener(
        "message",
        handleMessage
      );

      return () => {
        window.removeEventListener(
          "message",
          handleMessage
        );
      };
    },
    []
  );

  // ==========================================================
  // NOTIFICATION ACTIONS
  // ==========================================================

  useEffect(
    () => {
      const removeListener =
        handleNotificationAction(
          (
            rawData
          ) => {
            void import("@/lib/notification-inbox/native").then(({observeInboxNative})=>observeInboxNative(rawData,true));
            const data =
              getNotificationActionData(
                rawData
              );

            // CE05: capture before authentication, resolve only against the authenticated shared snapshot.
            if(data.type === "care_plan" || data.type === "health_insight" || data.vaultCarePlan === true || data.vaultHealthInsight === true){
              const intent=parseContextualNotificationIntent(data);
              if(intent && (!notificationScopeRef.current.userId || notificationScopeRef.current.userId===intent.userId))setContextualNotificationIntent(intent);
              return;
            }

            // M89: update notifications contain no clinical or person identifiers.
            if (data.type === "vault_update_available") {
              runAfterVaultBiometricUnlock(() => openVaultUpdateDestinationM117(router.push));
              return;
            }

            // M63: a native payload can contain patient and record IDs. Never log it.

            // V121: stock reviews use the same cold-start entry and biometric gate.
            if (data.type === "dose_stock_review") {
              if (!user?.id) return;
              void (async () => {
                try {
                  const target = await resolveMedicationStockReview(data, user.id, {
                    person: id => db.persons.get(id), medication: id => db.medicamentos.get(id),
                  });
                  if (!target) return;
                  if (target.personId !== activePersonId) await changePerson(target.personId);
                  runAfterVaultBiometricUnlock(() => router.push(target.destination));
                } catch (error) { console.error("[Vault V121] Falha ao abrir revisão de estoque:", error); }
              })();
              return;
            }
            // VAULT_NOTIFICATION_COLD_START_V86
            // O listener principal existe desde a primeira renderização do
            // shell. Ele também precisa conhecer os destinos que antes
            // dependiam de reconciliadores montados somente após o boot.
            if (
              data.type === "dose_reminder_group" ||
              data.type === "dose_overdue_group" ||
              data.type === "health_reminder" ||
              data.type === "health_event" ||
              data.vaultHealthEvent === true
            ) {
              void (async () => {
                try {
                  // Cold-start may deliver a notification before authentication has finished.
                  // Never navigate into clinical records for a different or unknown owner.
                  if (!user?.id) return;
                  if (data.userId && data.userId !== user.id) return;
                  if(notificationScopeRef.current.userId!==user.id)return;
                    if(data.eventKind==="receita"){
                      if(data.userId!==user.id||!data.personId||!data.eventId)return;
                      const doc=await db.documents.get(data.eventId);
                      if(!doc||doc.type!=="receita"||doc.user_id!==user.id||doc.person_id!==data.personId)return;
                    }
                  if (data.personId) {
                    const person = await db.persons.get(data.personId);
                    if (!person || person.user_id !== user.id) return;
                    if(notificationScopeRef.current.userId!==user.id)return;
                    if (data.personId !== activePersonId) await changePerson(data.personId);
                  }

                  let destination: string | null | undefined = data.targetRoute;

                  if (
                    data.type === "dose_reminder_group" ||
                    data.type === "dose_overdue_group"
                  ) {
                    destination = "/hoje";
                    destination = resolveDoseNotificationDestination(data.type, data.horario)
                      ?? resolveDoseNotificationDestination(data.type) ?? destination;
                  } else if (data.type === "health_event" || data.vaultHealthEvent === true) {
                    destination = data.eventKind==="receita"?resolveHealthEventDestination(data):resolveHealthEventDestination(data) ?? data.targetRoute;
                  }

                  if (!isSafeVaultNotificationRoute(destination)) return;

                  runAfterVaultBiometricUnlock(() => {
                    if(notificationScopeRef.current.userId!==user.id || (data.personId && notificationScopeRef.current.personId!==data.personId))return;
                    if (shouldSignalPendingDosesInPlace(destination, window.location.pathname)) {
                      window.dispatchEvent(new Event("vault:open-pending-doses"));
                    }
                    router.push(destination!);
                  });
                } catch (error) {
                  console.error(
                    "[Providers V86] Erro ao abrir notificação:",
                    error
                  );
                }
              })();

              return;
            }

            if (
              data.type ===
                "document_expiry" &&
              data.docId
            ) {
              const documentId =
                data.docId;

              void (
                async () => {
                  try {
                    const document =
                      await db.documents.get(
                        documentId
                      );

                    if(!user?.id || (document && document.user_id!==user.id))return;
                    if (
                      !document
                    ) {
                      console.warn(
                        "[Providers] Documento da notificação não encontrado:",
                        documentId
                      );

                      runAfterVaultBiometricUnlock(() => {
                        router.push("/documentos");
                      });

                      return;
                    }

                    /*
                     * Os detalhes modernos são person-scoped.
                     *
                     * Se a notificação pertence a outra pessoa,
                     * primeiro tornamos essa pessoa ativa pelo
                     * fluxo oficial do Vault.
                     */
                    if (
                      document.person_id &&
                      document.person_id !==
                        activePersonId
                    ) {
                      await changePerson(
                        document.person_id
                      );
                    }

                    const destination =
                      document.category_id ===
                      "saude"
                        ? `/saude/documentos/detalhes?id=${encodeURIComponent(
                            documentId
                          )}`
                        : `/documentos/detalhes?id=${encodeURIComponent(
                            documentId
                          )}`;

                    runAfterVaultBiometricUnlock(() => {
                      router.push(destination);
                    });
                  } catch (
                    error
                  ) {
                    console.error(
                      "[Providers] Erro ao abrir documento da notificação:",
                      error
                    );
                  }
                }
              )();

              return;
            }

            if (
              data.type ===
                "medication_renewal" &&
              data.medicamentoId
            ) {
              const medicamentoId =
                data.medicamentoId;

              void (
                async () => {
                  try {
                    const medicamento =
                      await db.medicamentos.get(
                        medicamentoId
                      );

                    if(!user?.id || (medicamento && medicamento.user_id!==user.id))return;
                    if (
                      !medicamento
                    ) {
                      console.warn(
                        "[Providers] Medicamento da renovação não encontrado:",
                        medicamentoId
                      );

                      runAfterVaultBiometricUnlock(() => {
                        router.push("/saude/medicamentos");
                      });

                      return;
                    }

                    if (
                      medicamento.person_id &&
                      medicamento.person_id !==
                        activePersonId
                    ) {
                      await changePerson(
                        medicamento.person_id
                      );
                    }

                    runAfterVaultBiometricUnlock(() => {
                      router.push(
                        `/saude/medicamentos/detalhes?id=${encodeURIComponent(
                          medicamentoId
                        )}`
                      );
                    });
                  } catch (
                    error
                  ) {
                    console.error(
                      "[Providers] Erro ao abrir renovação:",
                      error
                    );
                  }
                }
              )();

              return;
            }

            if (
              (data.type ===
                "dose_reminder" ||
               data.type ===
                "dose_overdue" ||
               data.type === "dose_planned" ||
               data.type === "dose_snooze_m99p3") &&
              data.medicamentoId &&
              data.actionId !==
                "TOMEI" &&
              data.actionId !==
                "IGNORAR"
            ) {
              const medicamentoId =
                data.medicamentoId;

              void (
                async () => {
                  try {
                    const medicamento =
                      await db.medicamentos.get(
                        medicamentoId
                      );

                    if (
                      !medicamento
                    ) {
                      console.warn(
                        "[Providers] Medicamento da dose não encontrado:",
                        medicamentoId
                      );

                      runAfterVaultBiometricUnlock(() => {
                        router.push("/saude/medicamentos");
                      });

                      return;
                    }

                    // M99 P3: o adiamento individual não pode atravessar contas.
                    if (data.type === "dose_snooze_m99p3" &&
                        (!user?.id || medicamento.user_id !== user.id ||
                         medicamento.person_id !== data.personId || data.userId !== user.id)) return;
                    if (
                      medicamento.person_id &&
                      medicamento.person_id !==
                        activePersonId
                    ) {
                      await changePerson(
                        medicamento.person_id
                      );
                    }

                    runAfterVaultBiometricUnlock(() => {
                      const destination = resolveDoseNotificationDestination(data.type, data.horario)
                        ?? resolveDoseNotificationDestination(data.type);
                      if (shouldSignalPendingDosesInPlace(destination, window.location.pathname)) {
                        window.dispatchEvent(new Event("vault:open-pending-doses"));
                      }
                      router.push(destination ??
                        `/saude/medicamentos/detalhes?id=${encodeURIComponent(medicamentoId)}`
                      );
                    });
                  } catch (
                    error
                  ) {
                    console.error(
                      "[Providers] Erro ao abrir lembrete de dose:",
                      error
                    );
                  }
                }
              )();
            }
          }
        );

      return () => {
        removeListener?.();
      };
    },
    [
      activePersonId,
      changePerson,
      handleNotificationAction,
      router,
      user?.id,
    ]
  );

  // ==========================================================
  // AUTH GUARD
  // ==========================================================

  useEffect(
    () => {
      if (
        loading
      ) {
        return;
      }

      if (isAuthEntry) return;

      if (
        !user
      ) {
        router.push(
          "/login"
        );
      }
    },
    [
      loading,
      user,
      pathname,
      isAuthEntry,
      router,
    ]
  );

  // Só decide onboarding depois do pull remoto. Assim um segundo aparelho
  // não fabrica uma pessoa duplicada antes de conhecer a nuvem.
  useEffect(() => {
    if (!loading && user && confirmedOwnerLookup && ownedPersonCount === 0 && !isOnboarding && pathname !== "/auth/callback") {
      router.replace("/onboarding");
    }
    if (!loading && user && ownedPersonCount && ownedPersonCount > 0 && isOnboarding) {
      router.replace("/");
    }
  }, [loading, user, confirmedOwnerLookup, ownedPersonCount, pathname, isOnboarding, router]);

  // ==========================================================
  // LOADING
  // ==========================================================

  if (loading) return <VaultStartupState phase="session"/>;

  // ==========================================================
  // PUBLIC AUTH ROUTES
  // ==========================================================

  // Onboarding is not a public route: the direct URL must respect the same
  // owner-scoped local count and initial cloud pull as navigation from Home.
  if (isAuthEntry) {
    return (
        <ErrorBoundary>
          <VaultEntrySuspense phase="entry">{children}</VaultEntrySuspense>
        </ErrorBoundary>
    );
  }

  // ==========================================================
  // NO USER YET
  // ==========================================================

  if (
    !user
  ) {
    return <VaultStartupState phase="entry"/>;
  }

  // Não libera o app normal enquanto o perfil principal ainda não existe.
  if (ownedPersonCount === undefined) {
    return <VaultStartupState phase="local"/>;
  }

  if (ownedPersonCount === 0 && !confirmedOwnerLookup) {
    return <VaultStartupState phase={!isOnline?"offline":pullError?"error":"cloud"} slow={slowPullOwner===user.id}
      onRetry={pullError&&isOnline?()=>{triggerHaptic("light");setPullAttempt(value=>value+1);}:undefined}/>;
  }

  if (isOnboarding && ownedPersonCount === 0) {
    return <ErrorBoundary><VaultEntrySuspense phase="profile">{children}</VaultEntrySuspense></ErrorBoundary>;
  }
  if (ownedPersonCount === 0 || isOnboarding) {
    return <VaultStartupState phase="profile"/>;
  }

  if (user && settledUserRef.current !== user.id && (!profileGateReady || (ownedPersonCount !== undefined && ownedPersonCount > 0 && activePersonLoading))) {
    return <VaultStartupState phase="profile"/>;
  }

  if (user && profileGateOpen && persons.length > 1) {
    return (
      <main className="fixed inset-0 z-[9999] overflow-y-auto bg-void text-ink-primary">
        <div className="mx-auto flex min-h-[100dvh] w-full max-w-md flex-col justify-center px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-[max(2rem,env(safe-area-inset-top))]">
          <div className="mb-8">
            <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-ice/20 bg-ice/10"><span className="font-display text-lg font-bold text-ice">V</span></div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.22em] text-ice/80">Vault</p>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-ink-primary">Quem está usando o Vault?</h1>
            <p className="mt-2 text-sm leading-6 text-ink-muted">Escolha o perfil para abrir os dados corretos.</p>
          </div>
          <div className="space-y-3">
            {persons.filter((person) => Boolean(person.id)).map((person) => {
              const personId = person.id!;
              const busy = profileGateBusy === personId;
              return (
                <button key={personId} type="button" disabled={Boolean(profileGateBusy)} onClick={() => void selectOpeningProfile(personId)} className="group flex w-full items-center gap-4 rounded-3xl border border-surface-border/60 bg-surface-raised/80 p-4 text-left shadow-lg shadow-black/10 transition active:scale-[0.985] disabled:opacity-60" style={{ borderColor: person.color ? `${person.color}55` : undefined }}>
                  {person.avatar_url ? <img src={person.avatar_url} alt={person.name} className="h-14 w-14 shrink-0 rounded-2xl border border-white/10 object-cover" /> : <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl text-lg font-bold text-white" style={{ backgroundColor: person.color || "#38BDF8" }}>{person.name?.charAt(0).toUpperCase() || "?"}</div>}
                  <div className="min-w-0 flex-1"><span className="block truncate font-display text-base font-semibold text-ink-primary">{person.name}</span><span className="mt-1 block text-xs text-ink-muted">{busy ? "Abrindo perfil..." : "Continuar com este perfil"}</span></div>
                  <span className="text-xl text-ink-faint transition-transform group-active:translate-x-1">›</span>
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => router.push("/pessoas")} className="mt-6 self-center rounded-xl px-4 py-2 text-sm font-medium text-ink-muted transition active:scale-95">Gerenciar pessoas</button>
        </div>
      </main>
    );
  }

  // ==========================================================
  // APP
  // ==========================================================

  return (
      <ErrorBoundary>
      <ExperiencePreferencesProvider userId={user.id}>
      <HealthIntelligenceProvider>
      <NotificationInboxObserver/>
      <ContextualNotificationEntry intent={contextualNotificationIntent} onConsume={setContextualNotificationIntent}/>
      {notificationReconcilersReady && (
        <>
          <HealthReminderReconciler />
          <RehabM5NotificationReconciler />
          <InsightNotificationReconciler />
          <DoseNotificationReconciler />
        </>
      )}
      <HealthConnectRuntime />
      <VaultUpdateReconciler />
      <GlobalSyncIssueAlert />
      <ContextualHelp userId={user.id} personId={activePersonId} />
        <TreatmentIdentityProviderR03>
        <Suspense fallback={null}><ContextualSearchHost userId={user.id} personId={activePersonId} personLabel={persons.find(p=>p.id===activePersonId)?.name}/></Suspense>
        <div className="min-h-screen pb-24 vault-app-shell-r03">
          <VaultAdaptiveFooterR03 />
          <Suspense
            fallback={
              <div className="mx-auto max-w-5xl px-4 pt-safe" aria-busy="true">
                <CardListSkeleton />
              </div>
            }
          >
            {children}
          </Suspense>

          <Suspense
            fallback={
              null
            }
          >
            <BottomNav />
          </Suspense>
        </div>
        </TreatmentIdentityProviderR03>
      </HealthIntelligenceProvider>
      </ExperiencePreferencesProvider>
      </ErrorBoundary>
  );
}
