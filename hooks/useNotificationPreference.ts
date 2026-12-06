// hooks/useNotificationPreference.ts
"use client";

import {
  useCallback,
  useEffect,
  useState,
} from "react";

import {
  isNotificationPreferenceEnabled,
  setNotificationPreferenceEnabled,
} from "@/lib/notifications";

export function useNotificationPreference() {
  const [
    isEnabled,
    setIsEnabled,
  ] = useState(false);

  const [
    isLoading,
    setIsLoading,
  ] = useState(true);

  useEffect(() => {
    const refresh=()=>{setIsEnabled(isNotificationPreferenceEnabled());setIsLoading(false);};
    refresh();window.addEventListener("vault:notification-preferences-changed",refresh);
    return()=>window.removeEventListener("vault:notification-preferences-changed",refresh);
  }, []);

  const updatePreference =
    useCallback(
      (
        enabled: boolean
      ) => {
        setNotificationPreferenceEnabled(
          enabled
        );

        setIsEnabled(
          enabled
        );
      },
      []
    );

  const toggle =
    useCallback(
      () => {
        updatePreference(
          !isEnabled
        );
      },
      [
        isEnabled,
        updatePreference,
      ]
    );

  const enable =
    useCallback(
      () => {
        updatePreference(
          true
        );
      },
      [
        updatePreference,
      ]
    );

  const disable =
    useCallback(
      () => {
        updatePreference(
          false
        );
      },
      [
        updatePreference,
      ]
    );

  return {
    isEnabled,
    isLoading,
    toggle,
    enable,
    disable,
  };
}
