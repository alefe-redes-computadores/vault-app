type HandlerEntry = { id: symbol; close: () => void };

const overlayStack: HandlerEntry[] = [];
const routeGuardStack: HandlerEntry[] = [];

export function registerOverlayCloseHandler(close: () => void): () => void {
  const id = Symbol("vault-overlay");
  overlayStack.push({ id, close });
  return () => {
    const idx = overlayStack.findIndex((entry) => entry.id === id);
    if (idx >= 0) overlayStack.splice(idx, 1);
  };
}

export function closeTopContinuityOverlay(): boolean {
  const top = overlayStack.at(-1);
  if (!top) return false;
  top.close();
  return true;
}

export function registerRouteBackGuard(handler: () => void): () => void {
  const id = Symbol("vault-route-guard");
  routeGuardStack.push({ id, close: handler });
  return () => {
    const idx = routeGuardStack.findIndex((entry) => entry.id === id);
    if (idx >= 0) routeGuardStack.splice(idx, 1);
  };
}

export function runTopRouteBackGuard(): boolean {
  const top = routeGuardStack.at(-1);
  if (!top) return false;
  top.close();
  return true;
}
