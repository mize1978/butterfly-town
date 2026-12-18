import { describe, expect, it } from "vitest";
import { TOWN } from "../test/town";
import { WALK_HEIGHT } from "./appearance";
import { phoneViewSize } from "../game/view-size";
import { follow, VIEW_SIZE, viewTarget } from "./camera";

describe("カメラ", () => {
  it("人物を中央付近に映し、街の外は映さない", () => {
    const v = viewTarget(TOWN, TOWN.spawn);
    expect(v.w).toBe(VIEW_SIZE.w);
    expect(v.x).toBeGreaterThanOrEqual(0);
    expect(v.x + v.w).toBeLessThanOrEqual(TOWN.size.width);
    const corner = viewTarget(TOWN, { x: TOWN.size.width, y: TOWN.size.height });
    expect(corner.x + corner.w).toBe(TOWN.size.width);
    expect(corner.y + corner.h).toBe(TOWN.size.height);
  });

  it("絵のいちばん上の裏道に立っても、頭（と画面の上の表示の分のゆとり）まで画面に収まる（スマホで、裏道を歩くと頭が切れた）", () => {
    const feet = { x: 1800, y: 142 }; // 裏道の上寄りに立った足元
    const HUD = 70; // 画面の上に重なる表示（街の名前・依頼の進み具合）の高さ（論理座標）
    for (const size of [VIEW_SIZE, phoneViewSize(390, 704, TOWN)]) {
      const v = viewTarget(TOWN, feet, size);
      expect(v.y, JSON.stringify(size)).toBeLessThanOrEqual(feet.y - WALK_HEIGHT - HUD);
    }
    // 余白は上だけ。広場では今まで通り、街の絵の外は映さない
    expect(viewTarget(TOWN, TOWN.spawn).y).toBeGreaterThanOrEqual(0);
  });

  it("街が映す範囲より小さければ、街全体を映す", () => {
    const { margin: _m, ...noMargin } = TOWN; // 上の余白の無い街
    const small = { ...noMargin, size: { width: 800, height: 500 } };
    expect(viewTarget(small, { x: 400, y: 250 })).toEqual({ x: 0, y: 0, w: 800, h: 500 });
  });

  it("少し遅れて追い、時間が経てば追いつく", () => {
    const from = viewTarget(TOWN, TOWN.spawn), to = { x: TOWN.spawn.x + 300, y: TOWN.spawn.y };
    const step = follow(TOWN, from, to, 1 / 60);
    expect(step.x).toBeGreaterThan(from.x);
    expect(step.x).toBeLessThan(viewTarget(TOWN, to).x);
    let v = from;
    for (let i = 0; i < 120; i++) v = follow(TOWN, v, to, 1 / 60);
    expect(v.x).toBeCloseTo(viewTarget(TOWN, to).x, 1);
  });
});

// 絵の上の端の続き（art/town-top.webp）は 125 の高さで描いてある。映してよい余白をそれより大きくすると、絵の無い所が見える
it("上の余白は、絵の上の端の続きの絵の高さに収める", () => {
  expect(TOWN.margin!.top).toBeLessThanOrEqual(125);
});
