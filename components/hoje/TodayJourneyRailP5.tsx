"use client";

import { useEffect, useState } from "react";
import { BookOpen, BrainCircuit, CalendarDays, Heart, Pill } from "lucide-react";
import styles from "./TodayJourneyRailP5.module.css";

export const todayAreas = {
  doses: { id: "hoje-doses", label: "Doses", Icon: Pill, tone: "text-teal-300" },
  agenda: { id: "hoje-agenda", label: "Agenda", Icon: CalendarDays, tone: "text-sky-300" },
  cuidado: { id: "hoje-cuidado", label: "Cuidado", Icon: Heart, tone: "text-emerald-300" },
  diario: { id: "hoje-diario", label: "Diário", Icon: BookOpen, tone: "text-amber-300", daily: true },
  brain: { id: "hoje-brain", label: "Brain", Icon: BrainCircuit, tone: "text-violet-300", daily: true },
} satisfies Record<string, { id: string; label: string; Icon: typeof Pill; tone: string; daily?: boolean }>;

const destinations = Object.values(todayAreas);
export function openTodayArea(id: string) {
  const target = document.getElementById(id);
  if (!target) return null;
  for (let element: HTMLElement | null = target; element; element = element.parentElement) {
    if (element instanceof HTMLDetailsElement) element.open = true;
  }
  if (target.parentElement?.hasAttribute("data-today-areas")) {
    for (const sibling of target.parentElement.children) {
      if (sibling !== target && sibling instanceof HTMLDetailsElement) sibling.open = false;
    }
  }
  return target;
}

/** Navigates to existing content without changing the selected day or clinical state. */
export function TodayJourneyRailP5({isToday, dailySections, pendingCount, onInteraction}: {
  isToday: boolean;
  dailySections: boolean;
  pendingCount: number;
  onInteraction: () => void;
}) {
  const [selected, setSelected] = useState<string | null>(null);
  useEffect(() => {
    const areas = document.querySelector("[data-today-areas]");
    if (!areas) return;
    const syncOpen = () => {
      const open = Array.from(areas.querySelectorAll<HTMLDetailsElement>(":scope > details[open]"));
      setSelected(current => open.some(area => area.id === current) ? current : open.at(-1)?.id ?? null);
    };
    syncOpen();
    const observer = new MutationObserver(changes => {
      const opened = changes.map(change => change.target).filter((target): target is HTMLDetailsElement =>
        target instanceof HTMLDetailsElement && target.parentElement === areas && target.open);
      if (opened.length) setSelected(opened.at(-1)!.id);
      else {
        const fallback = areas.querySelector<HTMLDetailsElement>("#hoje-doses");
        if (!areas.querySelector(":scope > details[open]") && fallback) fallback.open = true;
        syncOpen();
      }
    });
    observer.observe(areas, { subtree: true, attributes: true, attributeFilter: ["open"] });
    return () => observer.disconnect();
  }, [dailySections]);

  function jump(id: string) {
    const target = openTodayArea(id);
    if (!target) return;
    setSelected(id);
    onInteraction();

  }

  return (
    <nav data-vault-ia20-p5="today-journey" aria-label="Áreas do dia"
      className={`${styles.rail} min-w-0 gap-1`}>
      {destinations.filter(item => !("daily" in item) || dailySections).map(({id, label, Icon, tone}) => (
        <button key={id} type="button" data-today-target={id} onClick={() => jump(id)}
          aria-label={`Ir para ${label.toLowerCase()}`} aria-controls={id} aria-current={selected===id ? "location" : undefined}
          className="relative flex min-h-11 min-w-[44px] flex-1 py-2 flex-col items-center justify-center gap-1 rounded-xl border border-surface-border bg-surface-raised px-0.5 text-[10px] font-semibold text-ink-primary transition-colors hover:bg-surface active:bg-ice/25 focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice aria-[current=location]:border-ice/60 aria-[current=location]:bg-ice/15 motion-reduce:transition-none">
          <Icon size={19} className={`shrink-0 ${tone}`} aria-hidden="true"/>
          {label}
          {isToday && id === "hoje-doses" && pendingCount > 0 && (
            <span className="absolute right-0.5 top-0.5 rounded-full bg-surface px-1 py-0.5 text-[10px] font-bold tabular-nums text-amber-200"
              aria-label={`${pendingCount} doses pendentes`}>{pendingCount}</span>
          )}
        </button>
      ))}
    </nav>
  );
}
