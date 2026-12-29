// components/ToastProvider.tsx
"use client";

import { presentErrorToast } from "@/lib/user-operation-feedback";
import {
  createContext,
  ReactNode,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AlertCircle } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";

import {
  Toast,
  type ToastType,
} from "./Toast";
import { replaceOperationToast, resolveToastDuration } from "@/lib/ui/toast-lifecycle";

// ============================================================
// TIPOS
// ============================================================

export interface ToastAction {
  label: string;
  onClick: () => void;
}

export interface ToastOptions {
  duration?: number;
  action?: ToastAction;
  icon?: React.ElementType;
}

interface ToastData {
  id: string;
  operationKey?: string;
  detailLines?: readonly string[];
  message: string;
  type: ToastType;
  duration?: number;
  action?: ToastAction;
  icon?: React.ElementType;
}

export interface ToastContextType {
  showToast: (
    message: string,
    type?: ToastType,
    duration?: number,
    action?: ToastAction,
    icon?: React.ElementType,
    operationKey?: string,
    detailLines?: readonly string[]
  ) => string;

  /** Only confirmed automatic operations may use this channel; failures remain visible. */
  showAutomaticFeedback: (eventKey:string,message:string,type:ToastType)=>string|null;

  showSuccess: (
    message: string,
    duration?: number,
    action?: ToastAction,
    icon?: React.ElementType
  ) => string;

  showError: (
    message: string,
    duration?: number,
    icon?: React.ElementType
  ) => string;

  showInfo: (
    message: string,
    duration?: number,
    action?: ToastAction,
    icon?: React.ElementType
  ) => string;

  showLoading: (
    message: string,
    icon?: React.ElementType
  ) => string;

  updateToast: (
    id: string,
    data: Partial<
      Omit<ToastData, "id">
    >
  ) => void;

  hideToast: (
    id: string
  ) => void;

  clearToasts: () => void;
}

// ============================================================
// CONFIGURAÇÃO
// ============================================================

const MAX_VISIBLE_TOASTS = 3;

const ToastContext =
  createContext<
    ToastContextType | undefined
  >(undefined);

// ============================================================
// HELPERS
// ============================================================

function createToastId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID ===
      "function"
  ) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 10)}`;
}

// ============================================================
// HOOK
// ============================================================

export function useToast() {
  const context =
    useContext(ToastContext);

  if (!context) {
    throw new Error(
      "useToast must be used within ToastProvider"
    );
  }

  return context;
}

// ============================================================
// PROVIDER
// ============================================================

export function ToastProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [toasts, setToasts] =
    useState<ToastData[]>([]);
  const [details, setDetails] = useState<ToastData | null>(null);
  const reduceMotion = useReducedMotion();
  const automaticFeedback=useRef(new Map<string,{id:string;at:number}>());

  // ==========================================================
  // REMOVE
  // ==========================================================

  const hideToast = useCallback(
    (id: string) => {
      setToasts((current) =>
        current.filter(
          (toast) =>
            toast.id !== id
        )
      );
      setDetails(current => current?.id === id ? null : current);
    },
    []
  );

  const clearToasts =
    useCallback(() => {
      setToasts([]);
      setDetails(null);
      automaticFeedback.current.clear();
    }, []);

  // ==========================================================
  // UPDATE
  // ==========================================================

  const updateToast = useCallback(
    (
      id: string,
      data: Partial<
        Omit<ToastData, "id">
      >
    ) => {
      const applyToastUpdate = (toast: ToastData): ToastData => ({
        ...toast,
        ...data,
        message: (data.type ?? toast.type) === "error"
          ? presentErrorToast(data.message ?? toast.message)
          : data.message ?? toast.message,
        duration: resolveToastDuration(toast.type, toast.duration, data.type ?? toast.type, data.duration),
      });
      setToasts(current => current.map(toast => toast.id === id ? applyToastUpdate(toast) : toast));
      // The open receipt may outlive a transient toast evicted by unrelated
      // feedback. Update that exact receipt via the same transition, preserving
      // reading context until dismissal or replacement of its own operation.
      setDetails(current => current?.id === id ? applyToastUpdate(current) : current);
    },
    []
  );

  // ==========================================================
  // CREATE
  // ==========================================================

  const showToast = useCallback(
    (
      message: string,
      type: ToastType = "info",
      duration: number = 3000,
      action?: ToastAction,
      icon?: React.ElementType,
      operationKey?: string,
      detailLines?: readonly string[]
    ) => {
      const id =
        createToastId();

      const newToast: ToastData = {
        id,
        operationKey,
        detailLines:detailLines?.slice(),
        message: type === "error" ? presentErrorToast(message) : message,
        type,
        duration,
        action,
        icon,
      };

      setToasts((current) => {
        /**
         * Mantemos somente os mais recentes.
         *
         * Isso evita uma pilha enorme de notificações
         * quando várias operações acontecem em sequência.
         */
        const next = replaceOperationToast(current, newToast);

        const transient = next.filter((toast) => toast.type !== "error").slice(-MAX_VISIBLE_TOASTS);
        return next.filter((toast) => toast.type === "error" || transient.includes(toast));
      });

      if (operationKey) setDetails(current => current?.operationKey === operationKey ? null : current);
      return id;
    },
    []
  );

  // ==========================================================
  // HELPERS SEMÂNTICOS
  // ==========================================================
  // SILENT BY DESIGN: automatic progress/success is not a toast. Duplicate
  // automatic failures are coalesced briefly; distinct/explicit errors remain visible.
  const showAutomaticFeedback=useCallback((eventKey:string,message:string,type:ToastType)=>{
    if(type==="success"||type==="loading")return null;
    if(!eventKey.trim())return showToast(message,type);
    const now=Date.now(),key=JSON.stringify([eventKey,type,message]);
    for(const [id,row] of automaticFeedback.current)if(now-row.at>=15000)automaticFeedback.current.delete(id);
    const existing=automaticFeedback.current.get(key);if(existing)return existing.id;
    const id=showToast(message,type);automaticFeedback.current.set(key,{id,at:now});return id;
  },[showToast]);

  const showSuccess = useCallback(
    (
      message: string,
      duration: number = 3000,
      action?: ToastAction,
      icon?: React.ElementType
    ) => {
      return showToast(
        message,
        "success",
        duration,
        action,
        icon
      );
    },
    [showToast]
  );

  const showError = useCallback(
    (
      message: string,
      duration: number = 4000,
      icon?: React.ElementType
    ) => {
      return showToast(
        message,
        "error",
        duration,
        undefined,
        icon
      );
    },
    [showToast]
  );

  const showInfo = useCallback(
    (
      message: string,
      duration: number = 3000,
      action?: ToastAction,
      icon?: React.ElementType
    ) => {
      return showToast(
        message,
        "info",
        duration,
        action,
        icon
      );
    },
    [showToast]
  );

  const showLoading = useCallback(
    (
      message: string,
      icon?: React.ElementType
    ) => {
      return showToast(
        message,
        "loading",
        0,
        undefined,
        icon
      );
    },
    [showToast]
  );

  // ==========================================================
  // CONTEXT VALUE
  // ==========================================================

  const value =
    useMemo<ToastContextType>(
      () => ({
        showToast,
        showAutomaticFeedback,
        showSuccess,
        showError,
        showInfo,
        showLoading,
        updateToast,
        hideToast,
        clearToasts,
      }),
      [
        showToast,
        showAutomaticFeedback,
        showSuccess,
        showError,
        showInfo,
        showLoading,
        updateToast,
        hideToast,
        clearToasts,
      ]
    );

  // ==========================================================
  // RENDER
  // ==========================================================

  const visibleToasts = [...toasts.filter(toast => toast.type === "error"), ...toasts.filter(toast => toast.type !== "error")].slice(0, MAX_VISIBLE_TOASTS);

  return (
    <ToastContext.Provider
      value={value}
    >
      {children}

      <div
        className="pointer-events-none fixed inset-x-0 z-[140] flex justify-center px-4"
        style={{ top: "calc(max(env(safe-area-inset-top, 0px), var(--vault-native-statusbar-fallback, 0px)) + 12px)" }}
      >
        <div className="w-full max-w-sm space-y-2">
          <AnimatePresence initial={false}>
            {visibleToasts.map((toast) => (
              <motion.div key={toast.operationKey ?? toast.id} initial={reduceMotion ? false : { opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }} exit={reduceMotion ? undefined : { opacity: 0 }}
                transition={{ duration: reduceMotion ? 0 : 0.15 }}>
                <Toast message={toast.message} type={toast.type} duration={details?.id === toast.id ? 0 : toast.duration}
                  onClose={() => hideToast(toast.id)} icon={toast.icon} action={toast.action}
                  onDetails={toast.type === "error" || toast.detailLines?.length ? () => setDetails(toast) : undefined} />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
      {details && (
        <BottomSheet isOpen onClose={() => setDetails(null)} title={details.type==="error"?"Não foi possível concluir":"Detalhes do registro"}
          titleIcon={<AlertCircle className={details.type==="error"?"text-coral":details.type==="warning"?"text-amber-200":"text-ice"} size={22} aria-hidden="true" />}
          footer={<Button fullWidth onClick={() => setDetails(null)}>Entendi</Button>}>
          <section className="space-y-2 rounded-2xl bg-void p-4">
            <h3 className="font-medium text-ink-primary">{details.type==="error"?"O que aconteceu?":details.message}</h3>
            {details.type==="error"&&<p className="break-words text-sm text-ink-secondary">{details.message}</p>}
            {details.detailLines?.length? <ul className="space-y-3 border-t border-surface-border/50 pt-3">{details.detailLines.map((line,i)=><li key={i} className="break-words text-sm leading-relaxed text-ink-secondary">{line}</li>)}</ul>:null}
          </section>
          {details.action && <Button variant="secondary" className="mt-3" onClick={() => {
            const action = details.action;
            setDetails(null);
            hideToast(details.id);
            action?.onClick();
          }}>{details.action.label}</Button>}
        </BottomSheet>
      )}
    </ToastContext.Provider>
  );
}
