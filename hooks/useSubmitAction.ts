// hooks/useSubmitAction.ts
"use client";

import {
  useCallback,
  useState,
  useRef,
} from "react";
import {
  usePathname,
  useRouter,
} from "next/navigation";
import { operationFeedback, safeOperationDiagnostic } from "@/lib/user-operation-feedback";
import { useAuth } from "@/hooks/useAuth";
import { classifyOperationReason, recordOperationEvidence } from "@/lib/sync/diagnostics";
import { useToast } from "@/components/ToastProvider";
import { useHapticFeedback } from "@/lib/haptics";

function getCanonicalSubmitUrl(pathname: string) {
  const normalized =
    pathname.replace(/\/+$/, "");

  const parent = normalized.replace(
    /\/(novo|nova|editar)$/,
    ""
  );

  if (parent !== normalized && parent) {
    return parent;
  }

  if (normalized.startsWith("/saude/")) {
    return "/";
  }

  return "/mais";
}

export function useSubmitAction() {
  const submissionLock=useRef(false);
  const [isSubmitting, setIsSubmitting] =
    useState(false);

  const { user } = useAuth();
  const owner = user?.id;
  const pathname = usePathname();
  const router = useRouter();
  const { showToast } = useToast();
  const { trigger } = useHapticFeedback();

  const run = useCallback(
    async (
      action: () => Promise<any>,
      opts: {
        successMessage: string;
        errorMessage: string;
        goBackOnSuccess?: boolean;
        successUrl?: string | (() => string);
        /** Optional scoped UI lifetime guard; never cancels an already committed write. */
        shouldPresentOutcome?:()=>boolean;
      }
    ) => {
      if (isSubmitting || submissionLock.current) return;

      submissionLock.current=true;
      setIsSubmitting(true);

      try {
        await action();
        if(opts.shouldPresentOutcome?.()===false)return;

        trigger("success");
        showToast(
          opts.successMessage,
          "success"
        );

        if (opts.successUrl) {
          router.replace(typeof opts.successUrl === 'function' ? opts.successUrl() : opts.successUrl);
        } else if (opts.goBackOnSuccess) {
          router.replace(
            getCanonicalSubmitUrl(pathname)
          );
        }
      } catch (err) {
        if(opts.shouldPresentOutcome?.()===false)return;
        const diagnostic = safeOperationDiagnostic(err instanceof Error ? err.message : "");
        if (diagnostic) console.error("[Vault] Formulário", diagnostic);
        trigger("error");

        const category = pathname === "/saude/medicamentos/novo" ? "medication-create" : pathname === "/saude/medicamentos/editar" ? "medication-edit" : "form";
        const reason = classifyOperationReason(err);
        const stage = reason === "catalog" ? "catalog" : reason === "validation" ? "validation" : reason === "local-rejection" ? "local" : reason === "pending" ? "confirmation" : "unknown";
        const id = recordOperationEvidence(owner,category,stage,reason==="local-rejection"||reason==="validation"||reason==="catalog"?"failed":reason==="pending"?"pending":"unknown",reason);
        showToast(operationFeedback(err, opts.errorMessage, true) + (id ? " Referência: "+id.slice(0,8)+"." : ""), "error");
      } finally {
        submissionLock.current=false;
        setIsSubmitting(false);
      }
    },
    [
      isSubmitting,
      pathname,
      owner,
      router,
      showToast,
      trigger,
    ]
  );

  return {
    run,
    isSubmitting,
  };
}
