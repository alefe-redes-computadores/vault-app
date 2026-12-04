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
        successUrl?: string;
      }
    ) => {
      if (isSubmitting || submissionLock.current) return;

      submissionLock.current=true;
      setIsSubmitting(true);

      try {
        await action();

        trigger("success");
        showToast(
          opts.successMessage,
          "success"
        );

        if (opts.successUrl) {
          router.replace(opts.successUrl);
        } else if (opts.goBackOnSuccess) {
          router.replace(
            getCanonicalSubmitUrl(pathname)
          );
        }
      } catch (err) {
        const diagnostic = safeOperationDiagnostic(err instanceof Error ? err.message : "");
        if (diagnostic) console.error("[Vault] Formulário", diagnostic);
        trigger("error");

        showToast(operationFeedback(err, opts.errorMessage, true), "error");
      } finally {
        submissionLock.current=false;
        setIsSubmitting(false);
      }
    },
    [
      isSubmitting,
      pathname,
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
