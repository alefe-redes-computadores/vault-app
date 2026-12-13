"use client";

import { useEffect, useState } from "react";
import { getLocalTodayISO } from "@/lib/health-utils";

/** Atualiza compromissos e inteligência na virada do dia ou ao voltar ao app. */
export function useLocalDay(clockCheckMs?: number): string {
  const [today, setToday] = useState(() => getLocalTodayISO());

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let observedDay: string | undefined;
    const refresh = () => {
      clearTimeout(timer);
      if (document.hidden) return;
      const day = getLocalTodayISO();
      if (day !== observedDay) { observedDay = day; setToday(day); }
      const now = new Date();
      const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const untilMidnight = Math.max(1, midnight.getTime() - now.getTime() + 100);
      const delay = Number.isFinite(clockCheckMs) && clockCheckMs! >= 1000
        ? Math.min(clockCheckMs!, untilMidnight) : untilMidnight;
      timer = setTimeout(refresh, delay);
    };
    const onVisible = () => {
      refresh();
    };
    refresh();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("pageshow", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("pageshow", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [clockCheckMs]);

  return today;
}
