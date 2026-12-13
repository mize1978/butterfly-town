// 本番のエラー監視（Sentry・画面側）。ビルド時の VITE_SENTRY_DSN があるときだけ動かす（無ければ何も送らない。手元・テスト・CI も送らない）。
// - 送るのはエラーだけ（性能の計測・画面の録画は使わない）
// - 利用者の情報・Cookie・ヘッダー・本文・URL のクエリは送らない（@sentry/react 11 は既定で送るので、すべて明示して切る）
// - release は Render が入れるコミットの SHA（ビルド時の VITE_SENTRY_RELEASE。無ければ付けない）
import * as Sentry from "@sentry/react";

export type MonitoringEnv = { VITE_SENTRY_DSN?: string; VITE_SENTRY_ENVIRONMENT?: string; VITE_SENTRY_RELEASE?: string };

export const DATA_COLLECTION = { userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false } as const;

export function initMonitoring(env: MonitoringEnv = import.meta.env as MonitoringEnv): boolean {
  const dsn = env.VITE_SENTRY_DSN?.trim();
  if (!dsn) return false;
  Sentry.init({
    dsn,
    environment: env.VITE_SENTRY_ENVIRONMENT || "production",
    release: env.VITE_SENTRY_RELEASE || undefined,
    dataCollection: { ...DATA_COLLECTION, httpBodies: [] }
  });
  return true;
}

// React 19 の createRoot に渡すエラーの受け口。監視を動かしていないときは渡さない（React の既定どおりコンソールに出す）
export const rootErrorHandlers = (enabled: boolean) =>
  enabled ? { onUncaughtError: Sentry.reactErrorHandler(), onCaughtError: Sentry.reactErrorHandler(), onRecoverableError: Sentry.reactErrorHandler() } : {};
