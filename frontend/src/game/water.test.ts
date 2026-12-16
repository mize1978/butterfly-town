// 街の水路の水面を流れて見せる（#108）。水面の範囲は街の絵の水色から取り出した多角形（WATER_POLY）で、
// その中だけを動かす。橋・石畳・岸の花・植え込みは動かさない。動きを減らす設定・「水の動き：オフ」では止める。
// スマホ（狭い画面・タッチ）は軽い設定にする
import { describe, expect, it } from "vitest";
import { allowed, inside, type Point } from "../core/world";
import { TOWN } from "../test/town";
import { FLOW_DIR, WATER_BOUNDS, WATER_POLY, waterMotion, waterQuality, WATER_LOOK } from "./water";

const IN = (p: Point) => inside(p.x, p.y, WATER_POLY);

describe("水面の範囲（動かすのはここだけ）", () => {
  it("水路の水面（橋の下の手前・真ん中・右下の端）は範囲の中", () => {
    for (const p of [{ x: 860, y: 1430 }, { x: 1060, y: 1510 }, { x: 1260, y: 1630 }, { x: 960, y: 1610 }]) expect(IN(p), `${p.x},${p.y}`).toBe(true);
  });

  it("橋の石・橋の上の道・岸の花・手前の植え込み・街灯は範囲の外", () => {
    const outside = { 橋の石: { x: 1010, y: 1300 }, 橋の上の道: { x: 1260, y: 1240 }, 左の岸の花: { x: 660, y: 1380 }, 手前の植え込み: { x: 910, y: 1650 }, 右の街灯: { x: 1420, y: 1380 }, 右の橋の壁: { x: 1300, y: 1500 } };
    for (const [name, p] of Object.entries(outside)) expect(IN(p), name).toBe(false);
  });

  it("人が歩ける所（石畳・橋の上）には1点もかからない：人物の足元の地面は動かない", () => {
    const b = WATER_BOUNDS;
    for (let y = b.y; y <= b.y + b.h; y += 6) for (let x = b.x; x <= b.x + b.w; x += 6) if (IN({ x, y })) expect(allowed(TOWN, x, y, 0), `${x},${y}`).toBe(false);
  });

  it("範囲を囲む四角は水路のまわりだけ（街全体を描き直さない）", () => {
    expect(WATER_BOUNDS.w * WATER_BOUNDS.h).toBeLessThan(TOWN.size.width * TOWN.size.height * 0.12);
    for (const [x, y] of WATER_POLY) { expect(x).toBeGreaterThanOrEqual(WATER_BOUNDS.x); expect(x).toBeLessThanOrEqual(WATER_BOUNDS.x + WATER_BOUNDS.w); expect(y).toBeGreaterThanOrEqual(WATER_BOUNDS.y); expect(y).toBeLessThanOrEqual(WATER_BOUNDS.y + WATER_BOUNDS.h); }
  });

  it("流れの向きは、橋の下（左上）から手前の右下へ。長さ1", () => {
    expect(Math.hypot(FLOW_DIR.x, FLOW_DIR.y)).toBeCloseTo(1, 6);
    expect(FLOW_DIR.x).toBeGreaterThan(0);
    expect(FLOW_DIR.y).toBeGreaterThan(0);
  });
});

describe("動かすかどうか・重さ", () => {
  it("動きを減らす設定、または「水の動き：オフ」を選んでいるときは止める。それ以外は動かす", () => {
    expect(waterMotion({ reduced: false, saved: null })).toBe(true);
    expect(waterMotion({ reduced: false, saved: "on" })).toBe(true);
    expect(waterMotion({ reduced: false, saved: "off" })).toBe(false);
    expect(waterMotion({ reduced: true, saved: null })).toBe(false);
    expect(waterMotion({ reduced: true, saved: "on" })).toBe(false);
  });

  it("スマホ（狭い画面・タッチ）は軽い設定：水面の範囲の画像を半分の細かさにし、揺れと光を控えめにする", () => {
    expect(waterQuality({ narrowOrTouch: true })).toBe("lite");
    expect(waterQuality({ narrowOrTouch: false })).toBe("full");
    expect(WATER_LOOK.lite.maskScale).toBeLessThan(WATER_LOOK.full.maskScale);
    expect(WATER_LOOK.lite.ripple).toBeLessThan(WATER_LOOK.full.ripple);
    expect(WATER_LOOK.lite.glint).toBeLessThan(WATER_LOOK.full.glint);
  });

  it("揺れは数ピクセルまで（街の絵の柄が崩れない）", () => {
    expect(WATER_LOOK.full.ripple).toBeLessThanOrEqual(3);
  });

  it("実際に遊ぶ倍率でも流れが分かる：下流へ進む光のさざ波があり、速さは 36px/秒 以上（PC・スマホとも）", () => {
    for (const q of ["full", "lite"] as const) {
      const look = WATER_LOOK[q] as Record<string, number>;
      expect(look.speed, q).toBeGreaterThanOrEqual(36);
      expect(look.flowGlint, q).toBeGreaterThan(0);
    }
  });

  it("水面の自然さ：流れの濃淡は ±12% まで、流れる光はスマホのほうが控えめ", () => {
    for (const q of ["full", "lite"] as const) {
      const swell = (WATER_LOOK[q] as Record<string, number>).swell;
      expect(swell, q).toBeGreaterThan(0);
      expect(swell, q).toBeLessThanOrEqual(0.12);
    }
    expect((WATER_LOOK.lite as Record<string, number>).flowGlint).toBeLessThanOrEqual((WATER_LOOK.full as Record<string, number>).flowGlint);
  });
});
