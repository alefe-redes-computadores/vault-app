"use client";

/** Guard for asynchronous confirmations. It owns no clinical data or storage writer.
 * The dialog's presentation and keyboard/back/scroll behavior stay in ConfirmationModal.
 */
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { ConfirmationModalType } from "@/components/ConfirmationModal";

type Scope = readonly unknown[];
type Intent = {
  title: string;
  message: ReactNode;
  confirmLabel: string;
  type: ConfirmationModalType;
  validate?: () => boolean | Promise<boolean>;
  execute: (isCurrent: () => boolean) => void | Promise<void>;
  onError: (error: unknown) => void;
};
type Captured = { intent: Intent; owner: number; revision: number; started: boolean };
type Presentation = Pick<Intent, "title" | "message" | "confirmLabel" | "type">;
const same = (a: Scope, b: Scope) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
const visible = () => typeof document !== "undefined" && document.visibilityState !== "hidden";
const thenable = (v: unknown): v is PromiseLike<unknown> => !!v && typeof (v as PromiseLike<unknown>).then === "function";

export function useScopedConfirmation(scope: Scope, revision: Scope, onInvalidated: () => void) {
  const [view, setView] = useState<Presentation | null>(null);
  const [busy, setBusy] = useState(false);
  const ownerRef = useRef({ values: scope, version: 0 });
  const revisionRef = useRef({ values: revision, version: 0 });
  const mounted = useRef(false);
  const pending = useRef<Captured | null>(null);
  const active = useRef<symbol | null>(null);
  const invalidatedRef = useRef(onInvalidated);

  function discard(notify: boolean) {
    const attempt = pending.current;
    pending.current = null;
    if (mounted.current) {
      setView(null);
      if (notify && attempt && !attempt.started) invalidatedRef.current();
    }
  }

  useLayoutEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      ownerRef.current.version++;
      pending.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    invalidatedRef.current = onInvalidated;
    if (!same(ownerRef.current.values, scope)) {
      ownerRef.current = { values: scope, version: ownerRef.current.version + 1 };
      discard(true);
    }
    if (!same(revisionRef.current.values, revision)) {
      revisionRef.current = { values: revision, version: revisionRef.current.version + 1 };
      if (!pending.current?.started) discard(true);
    }
  });

  function invalidate() {
    ownerRef.current.version++;
    discard(true);
  }

  useEffect(() => {
    const onVisibility = () => { if (!visible()) invalidate(); };
    const onPageHide = () => invalidate();
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("popstate", onPageHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("popstate", onPageHide);
    };
  }, []);

  const isBlocked = () => !!pending.current || !!active.current;
  const current = (owner: number) => mounted.current && visible() && ownerRef.current.version === owner;
  function request(intent: Intent): boolean {
    if (!mounted.current || !visible() || isBlocked()) return false;
    pending.current = { intent, owner: ownerRef.current.version, revision: revisionRef.current.version, started: false };
    setView({ title: intent.title, message: intent.message, confirmLabel: intent.confirmLabel, type: intent.type });
    return true;
  }
  function cancel() {
    if (!active.current) discard(false);
  }
  function begin() {
    if (!mounted.current || !visible() || isBlocked()) return null;
    const token = Symbol(), owner = ownerRef.current.version;
    active.current = token;
    setBusy(true);
    return {
      isCurrent: () => current(owner),
      finish: () => {
        if (active.current !== token) return;
        active.current = null;
        if (mounted.current) setBusy(false);
      },
    };
  }
  async function confirm() {
    const attempt = pending.current;
    if (!attempt || active.current) return;
    const token = Symbol();
    active.current = token; // Synchronous: a second click cannot start the writer.
    const isCurrent = () => current(attempt.owner);
    const valid = () => pending.current === attempt && isCurrent() && revisionRef.current.version === attempt.revision;
    try {
      if (!valid()) { discard(true); return; }
      const proof = attempt.intent.validate?.() ?? true;
      let accepted: unknown = proof;
      if (thenable(proof)) { setBusy(true); accepted = await proof; }
      if (accepted !== true || !valid()) { if (pending.current === attempt) discard(true); return; }
      attempt.started = true;
      const result = attempt.intent.execute(isCurrent);
      if (thenable(result)) { setBusy(true); await result; }
    } catch (error) {
      if (isCurrent()) attempt.intent.onError(error);
    } finally {
      if (pending.current === attempt) discard(false);
      if (active.current === token) active.current = null;
      if (mounted.current) setBusy(false);
    }
  }
  return {
    request, cancel, invalidate, begin, isBlocked,
    busy: busy || view !== null,
    modalProps: {
      isOpen: view !== null,
      title: view?.title ?? "",
      message: view?.message ?? "",
      confirmLabel: view?.confirmLabel ?? "Confirmar",
      type: view?.type ?? "info" as ConfirmationModalType,
      isLoading: busy,
      onClose: cancel,
      onConfirm: confirm,
    },
  };
}
