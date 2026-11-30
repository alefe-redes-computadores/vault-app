"use client";

import { useEffect, useRef } from "react";

type Input = {
  userId?: string;
  personId?: string | null;
  day: string;
  ready: boolean;
  focus: string | null;
  retro: boolean;
  hasDoses: boolean;
  hasAgenda: boolean;
};

const areas = ["doses", "agenda", "cuidado", "diario", "brain"] as const;

/** The first useful scoped projection can arrive after the empty local snapshot.
 * Once an area was chosen, sync cannot override it or a manual interaction. */
export function useTodayContextualDisclosure(input: Input) {
  const initialized = useRef<{ context: string; root: Element; chosen: boolean } | null>(null);
  const { userId, personId, day, ready, focus, retro, hasDoses, hasAgenda } = input;
  const automatic = hasDoses ? "doses" : hasAgenda ? "agenda" : null;

  useEffect(() => {
    if (!userId || !personId) return;
    const root = document.querySelector("[data-today-areas]");
    if (!root) return;
    const items = areas.flatMap(area => {
      const node = root.querySelector<HTMLDetailsElement>(`details#hoje-${area}`);
      return node ? [{ area, node }] : [];
    });
    if (!items.length) return;

    const prefix = `vault:ui360:today:${JSON.stringify([userId, personId, day])}:`;
    const context = JSON.stringify([userId, personId, day, focus, retro]);
    const read = (area: string) => {
      try { return sessionStorage.getItem(prefix + area); }
      catch { return null; }
    };
    const write = (area: string, open: boolean) => {
      state.chosen = true;
      try { sessionStorage.setItem(prefix + area, open ? "1" : "0"); }
      catch { /* the in-memory choice still holds for this view */ }
    };

    const previous = initialized.current;
    const changed = previous?.context !== context || previous.root !== root;
    const state = changed ? { context, root, chosen: false } : previous;
    initialized.current = state;

    const explicitTarget = items.find(item => item.area === focus)?.area ??
      (retro ? "doses" : null);
    const target = explicitTarget ?? (ready ? automatic : null);
    const saved = new Map(items.map(({ area }) => [area, read(area)]));
    const hasSavedChoice = Array.from(saved.values()).some(value => value !== null);
    if (changed || (!state.chosen && target)) {
      for (const { area, node } of items) {
        const preference = saved.get(area);
        node.open = explicitTarget === area || (preference != null
          ? preference === "1"
          : !hasSavedChoice && area === target);
      }
      state.chosen = hasSavedChoice || target !== null;
    }

    const rail = document.querySelector('[data-vault-ia20-p5="today-journey"]');
    const rememberJump = (event: Event) => {
      const button = event.target instanceof Element
        ? event.target.closest<HTMLElement>("[data-today-target]")
        : null;
      const item = items.find(({ node }) => node.id === button?.dataset.todayTarget);
      if (item) write(item.area, true);
    };
    rail?.addEventListener("click", rememberJump);
    const cleanups = items.map(({ area, node }) => {
      const summary = node.querySelector<HTMLElement>(":scope > summary");
      const remember = (event: MouseEvent) => {
        if (!event.defaultPrevented) write(area, !node.open);
      };
      summary?.addEventListener("click", remember);
      return () => summary?.removeEventListener("click", remember);
    });
    return () => {
      rail?.removeEventListener("click", rememberJump);
      cleanups.forEach(cleanup => cleanup());
    };
  }, [userId, personId, day, ready, focus, retro, automatic]);
}
