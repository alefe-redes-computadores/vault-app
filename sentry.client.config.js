"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const Sentry = require("@sentry/nextjs");
const { privacyOptions } = require("./lib/observability/sentry-privacy");

Sentry.init({
  dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,
  environment: process.env.NEXT_PUBLIC_VERCEL_ENV || "development",
  enabled: process.env.NODE_ENV === "production" && !!process.env.NEXT_PUBLIC_SENTRY_DSN,
  ...privacyOptions,
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 0,
});
