"use client";

import { useCallback } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { preserveReturnTarget, safeReturnTarget } from "@/lib/navigation/return-context";
import { popContextualBack, resolveContextualBack } from "@/lib/navigation/vault-continuity";
import { useAuth } from "@/hooks/useAuth";
import { useActivePersonId } from "@/hooks/useActivePersonId";

export function useReturnContext(fallback: string) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { user } = useAuth();
  const { activePersonId } = useActivePersonId();

  const queryString = params.toString();
  const currentHref = `${pathname || "/"}${queryString ? `?${queryString}` : ""}`;
  const explicit = params.get("return_to");
  const scope = { userId: user?.id, personId: activePersonId };
  const storage = typeof window !== "undefined" ? window.localStorage : null;

  const backTarget = explicit
    ? safeReturnTarget(explicit, fallback)
    : resolveContextualBack(scope, currentHref, explicit, fallback, storage);

  const goBack = useCallback(() => {
    const target = popContextualBack(scope, currentHref, explicit, fallback, storage);
    router.replace(target);
  }, [router, scope.userId, scope.personId, currentHref, explicit, fallback]);

  return {
    backTarget,
    goBack,
    preserveReturn: (href: string) => preserveReturnTarget(href, params),
  };
}
