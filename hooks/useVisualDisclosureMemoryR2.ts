"use client";
import { useEffect } from "react";
import { VAULT_UPDATE_FRAGMENT_M117 } from "@/lib/updates/update-navigation-m117";
/** R2: visual-only state per signed-in context, never reads or writes health data. */
export function useVisualDisclosureMemoryR2(scope: string, userId: string | undefined, personId: string | null | undefined) {
  useEffect(() => {
    if (!userId || !personId) return;
    const elements = Array.from(document.querySelectorAll<HTMLDetailsElement>("details[data-vault-remember-r2]"));
    // Chromium can reveal fragment ancestors before React effects run.
    const contextualTarget = scope === "mais" && window.location.hash === VAULT_UPDATE_FRAGMENT_M117
      ? document.getElementById(VAULT_UPDATE_FRAGMENT_M117.slice(1))
      : null;
    const cleanups: Array<() => void> = [];
    for (const element of elements) {
      const key = element.dataset.vaultRememberR2;
      if (!key || !/^[a-z-]{1,32}$/.test(key)) continue;
      const storageKey = `vault:ui360:r2:${scope}:${userId}:${personId}:${key}`;
      if (contextualTarget && element.contains(contextualTarget)) element.dataset.vaultContextOpen = "1";
      try {
        const saved = sessionStorage.getItem(storageKey);
        if (element.dataset.vaultContextOpen === "1") element.open = true;
        else if (saved === "1") element.open = true;
        else if (saved === "0") element.open = false;
        else if (element.dataset.vaultDefaultOpen !== undefined) element.open = element.dataset.vaultDefaultOpen === "1";
      } catch { /* armazenamento desabilitado nao altera o aplicativo */ }
      const remember = () => {
        if (element.dataset.vaultContextOpen === "1") {
          if (element.open) return;
          delete element.dataset.vaultContextOpen;
        }
        try { sessionStorage.setItem(storageKey, element.open ? "1" : "0"); }
        catch { /* preferencias visuais opcionais */ }
      };
      element.addEventListener("toggle", remember);
      cleanups.push(() => element.removeEventListener("toggle", remember));
    }
    return () => cleanups.forEach(cleanup => cleanup());
  }, [scope, userId, personId]);
}
