// 2026-12-11：街が 3000×2098 になって（12/08）、同じ範囲を映すと寄りすぎて見えた。映す範囲を 1.25 倍（倍率 80%）に広げる。
// 住民の名札と店の看板（スクーター修理）は、画面の上での文字の大きさを今までどおりに保つ。
// 移動・クリックの座標・会話・障害物は街の座標で決まるので、映す範囲を変えても同じに動く
import { describe, expect, it } from "vitest";
import { TOWN } from "../test/town";
import { VIEW_SIZE, viewTarget } from "../core/camera";
import { phoneViewSize, tagStyle } from "./view-size";
import { Session } from "./session";

// 広げる前の範囲と名札の文字（街の座標）
const OLD = { pc: { w: 1100, h: 660, font: 22, padX: 10, padY: 4 }, phone: { w: 440, font: 15, padX: 8, padY: 2 } };

describe("カメラの倍率 80%（映す範囲を 1.25 倍）", () => {
  it("PC は 1100×660 から 1375×825 へ（縦横比は同じ）", () => {
    expect(VIEW_SIZE).toEqual({ w: 1375, h: 825 });
    expect(VIEW_SIZE.w / VIEW_SIZE.h).toBeCloseTo(OLD.pc.w / OLD.pc.h, 6);
  });

  it("幅390px の縦画面は横 440 から 550 へ", () => {
    for (const h of [620, 704]) expect(phoneViewSize(390, h, TOWN).w).toBe(550);
  });

  it("名札・看板の文字は、画面の上で今までと同じ大きさ（街の座標では 1.25 倍）", () => {
    const pc = tagStyle(false), phone = tagStyle(true);
    // 画面の上の大きさ ＝ 街の座標の大きさ ÷ 映す横幅 × 画面の横幅。画面の横幅は同じなので、映す横幅との比で比べる
    expect(pc.font / VIEW_SIZE.w).toBeCloseTo(OLD.pc.font / OLD.pc.w, 6);
    expect(pc.padX / VIEW_SIZE.w).toBeCloseTo(OLD.pc.padX / OLD.pc.w, 6);
    expect(pc.padY / VIEW_SIZE.w).toBeCloseTo(OLD.pc.padY / OLD.pc.w, 6);
    const w = phoneViewSize(390, 704, TOWN).w;
    expect(phone.font / w).toBeCloseTo(OLD.phone.font / OLD.phone.w, 6);
    expect(phone.padX / w).toBeCloseTo(OLD.phone.padX / OLD.phone.w, 6);
  });

  it("映す範囲を変えても、移動と到着は同じ（街の座標で決まる）", () => {
    const a = new Session(TOWN), b = new Session(TOWN);
    b.setViewSize({ w: 1100, h: 660 });
    const to = { x: TOWN.spawn.x - 80, y: TOWN.spawn.y + 80 };
    a.goTo(to); b.goTo(to);
    for (let i = 0; i < 240; i++) { a.tick(1 / 60); b.tick(1 / 60); }
    expect(a.sim.pos).toEqual(b.sim.pos);
    expect(a.nearSpot).toBe(b.nearSpot);
    expect(viewTarget(TOWN, a.sim.pos).w).toBe(1375);
  });
});
