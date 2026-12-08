"use client";

import * as Sentry from "@sentry/nextjs";
import { useCallback } from "react";

export function useSentry() {
  const captureException = useCallback((error: Error, _context?: Record<string, unknown>) => {
    Sentry.captureException(error);
  }, []);

  const captureMessage = useCallback((_message: string, level: 'info' | 'warning' | 'error' = 'info') => {
    Sentry.captureMessage("VAULT_RUNTIME_SIGNAL", level);
  }, []);

  const setUser = useCallback((_user: { id?: string; email?: string; name?: string }) => {
    Sentry.setUser(null);
  }, []);

  return {
    captureException,
    captureMessage,
    setUser,
  };
}