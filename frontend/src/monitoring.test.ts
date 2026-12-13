import { beforeEach, describe, expect, it, vi } from "vitest";

const init = vi.fn();
vi.mock("@sentry/react", () => ({ init: (o: unknown) => init(o), reactErrorHandler: () => () => {} }));
const { DATA_COLLECTION, initMonitoring, rootErrorHandlers } = await import("./monitoring");

describe("本番のエラー監視（Sentry・画面側）", () => {
  beforeEach(() => init.mockClear());

  it("VITE_SENTRY_DSN が無い・空なら動かさない（何も送らない）", () => {
    expect(initMonitoring({})).toBe(false);
    expect(initMonitoring({ VITE_SENTRY_DSN: "  " })).toBe(false);
    expect(init).not.toHaveBeenCalled();
    expect(rootErrorHandlers(false)).toEqual({});
  });

  it("DSN があれば動かし、利用者の情報・Cookie・ヘッダー・本文・URL のクエリは送らない。性能の計測は使わない", () => {
    expect(initMonitoring({ VITE_SENTRY_DSN: "https://public@example.ingest.sentry.io/1", VITE_SENTRY_RELEASE: "abc1234" })).toBe(true);
    const options = init.mock.calls[0][0];
    expect(options).toMatchObject({ dsn: "https://public@example.ingest.sentry.io/1", environment: "production", release: "abc1234" });
    expect(options.dataCollection).toEqual({ userInfo: false, cookies: false, httpHeaders: false, httpBodies: [], urlQueryParams: false });
    expect(options.dataCollection).toEqual(DATA_COLLECTION);
    expect(options).not.toHaveProperty("tracesSampleRate");
    expect(options).not.toHaveProperty("integrations");
    expect(Object.keys(rootErrorHandlers(true)).sort()).toEqual(["onCaughtError", "onRecoverableError", "onUncaughtError"]);
  });

  it("版が分からないときは release を付けない", () => {
    initMonitoring({ VITE_SENTRY_DSN: "https://public@example.ingest.sentry.io/1" });
    expect(init.mock.calls[0][0].release).toBeUndefined();
  });
});
