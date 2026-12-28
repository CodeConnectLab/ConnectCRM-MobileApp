/**
 * Crash/error reporting (Sentry).
 *
 * Off until a DSN is pasted below. Get one free at sentry.io:
 * create a project of type "React Native" → Settings → Client Keys (DSN).
 * The DSN is a publishable key, safe to keep in source.
 */
import * as Sentry from '@sentry/react-native';

export const SENTRY_DSN =
  'https://ac9f5e887da9982b4fa659d6e393d40e@o4512636768419840.ingest.de.sentry.io/4512636796272720';

export function initSentry() {
  if (!SENTRY_DSN) {
    return;
  }
  Sentry.init({
    dsn: SENTRY_DSN,
    // Errors + ANRs/native crashes only; no performance tracing (keeps the
    // free quota for what matters).
    tracesSampleRate: 0,
  });
}
