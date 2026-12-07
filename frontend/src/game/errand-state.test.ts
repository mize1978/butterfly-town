// #45 スクーター修理の依頼の進み具合を Session から分けたもの
import { describe, expect, it } from "vitest";
import { START, type Outcome, type Repair } from "./errand";
import { ErrandState } from "./errand-state";

describe("ErrandState", () => {
  it("合う操作だけ進め、合わない操作は状態を変えずに理由を返す", () => {
    const e = new ErrandState();
    expect(e.repair).toBe(START);
    const ok = (r: Repair): Outcome => ({ ok: true, next: { ...r, accepted: true }, message: "受けた" });
    const ng = (r: Repair): Outcome => ({ ok: false, next: r, message: "まだ" });
    expect(e.act(ng)).toEqual({ ok: false, next: START, message: "まだ" });
    expect(e.repair).toBe(START);
    expect(e.act(ok).ok).toBe(true);
    expect(e.repair.accepted).toBe(true);
  });
});
