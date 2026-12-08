"use strict";

// Only a coarse runtime signal and static chunk coordinates are sent.
// No record paths, queries, user identifiers, raw errors or free text.
function sanitizeSentryError(event) {
  if (!event || typeof event !== "object") return null;
  const values = Array.isArray(event.exception?.values) ? event.exception.values : [];
  if (values.some(value => typeof value?.value === "string" &&
    /ResizeObserver|AbortError|Loading chunk failed/.test(value.value))) return null;
  const frames = [];
  for (const value of values) {
    for (const frame of Array.isArray(value?.stacktrace?.frames) ? value.stacktrace.frames : []) {
      if (typeof frame?.filename !== "string") continue;
      const match = frame.filename.match(/(?:^|\/)_next\/static\/chunks\/((?:[0-9]+-|webpack-|main-app-|framework-)?[a-f0-9]{8,64}\.js)(?:[?#].*)?$/);
      if (!match) continue;
      const clean = { filename: "/_next/static/chunks/" + match[1] };
      if (Number.isSafeInteger(frame.lineno) && frame.lineno >= 0) clean.lineno = frame.lineno;
      if (Number.isSafeInteger(frame.colno) && frame.colno >= 0) clean.colno = frame.colno;
      frames.push(clean);
    }
  }
  const result = { type: undefined, platform: "javascript", message: values.length ? "VAULT_RUNTIME_ERROR" : "VAULT_RUNTIME_SIGNAL" };
  if (typeof event.event_id === "string" && /^[a-f0-9]{32}$/.test(event.event_id)) result.event_id = event.event_id;
  if (typeof event.timestamp === "number" && Number.isFinite(event.timestamp)) result.timestamp = event.timestamp;
  if (event.environment === "production" || event.environment === "preview" || event.environment === "development") result.environment = event.environment;
  if (typeof event.release === "string" && /^[a-f0-9]{7,64}$/.test(event.release)) result.release = event.release;
  if (values.length) result.exception = { values: [{ type: "Error", value: "VAULT_RUNTIME_ERROR", ...(frames.length ? { stacktrace: { frames: frames.slice(-20) } } : {}) }] };
  return result;
}

const privacyOptions = {
  sendDefaultPii: false,
  tracesSampleRate: 0,
  beforeSend: sanitizeSentryError,
  beforeSendTransaction: () => null,
  beforeBreadcrumb: () => null,
};

module.exports = { sanitizeSentryError, privacyOptions };
