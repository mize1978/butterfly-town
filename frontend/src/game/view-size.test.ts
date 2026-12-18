import { describe, expect, it } from "vitest";
import { TOWN } from "../test/town";
import { follow, VIEW_SIZE, viewTarget } from "../core/camera";
import { desktopViewSize, PHONE_MIN_VIEW, phoneViewSize, residentTagY, tagBelowHud } from "./view-size";
import { Session } from "./session";

const ratio = (w: number, h: number) => w / h;

describe("スマホで映す範囲", () => {
  it("縦画面では枠と同じ縦長の形で、横は最低範囲を映す", () => {
    const v = phoneViewSize(390, 620, TOWN);
    expect(v.w).toBe(PHONE_MIN_VIEW.w);
    expect(ratio(v.w, v.h)).toBeCloseTo(ratio(390, 620), 2);
    expect(v.h).toBeGreaterThan(v.w);
  });

  it("横画面では枠と同じ横長の形で、縦は最低範囲を映す", () => {
    const v = phoneViewSize(800, 260, TOWN);
    expect(v.h).toBe(PHONE_MIN_VIEW.h);
    expect(ratio(v.w, v.h)).toBeCloseTo(ratio(800, 260), 2);
  });

  it("街より大きくなる形では、形を保ったまま街に収める", () => {
    const v = phoneViewSize(1000, 120, TOWN);
    expect(v.w).toBeLessThanOrEqual(TOWN.size.width);
    expect(ratio(v.w, v.h)).toBeCloseTo(ratio(1000, 120), 1);
  });
});

describe("PC で映す範囲（枠と同じ形。絵は引き伸ばさない）", () => {
  it("横長の枠では、高さは今までと同じ 825 のまま、左右に見える範囲を広げる", () => {
    for (const [w, h] of [[1888, 880], [1256, 500], [2528, 1200]]) {
      const v = desktopViewSize(w, h, TOWN);
      expect(v.h, `${w}x${h}`).toBe(VIEW_SIZE.h);
      expect(v.w).toBeGreaterThan(VIEW_SIZE.w);
      expect(ratio(v.w, v.h)).toBeCloseTo(ratio(w, h), 2);
    }
  });

  it("縦長の枠（タブレットの縦など）では、幅は 1375 のまま、上下に見える範囲を広げる", () => {
    const v = desktopViewSize(736, 780, TOWN);
    expect(v.w).toBe(VIEW_SIZE.w);
    expect(ratio(v.w, v.h)).toBeCloseTo(ratio(736, 780), 2);
  });

  it("とても横長でも街に収まり、大きさが測れないときは 1375×825", () => {
    expect(desktopViewSize(4000, 600, TOWN).w).toBeLessThanOrEqual(TOWN.size.width);
    expect(desktopViewSize(0, 0, TOWN)).toEqual(VIEW_SIZE);
  });
});

describe("映す大きさを変えたとき", () => {
  it("PC の大きさは何も渡さなければ VIEW_SIZE（1375×825）", () => {
    const s = new Session(TOWN);
    expect(s.view).toEqual(viewTarget(TOWN, TOWN.spawn));
    expect([s.view.w, s.view.h]).toEqual([Math.min(VIEW_SIZE.w, TOWN.size.width), Math.min(VIEW_SIZE.h, TOWN.size.height)]);
    expect(follow(TOWN, s.view, TOWN.spawn, 1 / 60)).toEqual(follow(TOWN, s.view, TOWN.spawn, 1 / 60, VIEW_SIZE));
  });

  it("画面の向きを変えると、人物を中心にすぐ映し直し、その後も同じ大きさで追う", () => {
    const s = new Session(TOWN), size = phoneViewSize(390, 620, TOWN);
    s.setViewSize(size);
    expect([s.view.w, s.view.h]).toEqual([size.w, size.h]);
    expect(s.view).toEqual(viewTarget(TOWN, s.sim.pos, size));
    for (let i = 0; i < 60; i++) s.tick(1 / 60);
    expect([s.view.w, s.view.h]).toEqual([size.w, size.h]);
  });
});

describe("スマホで、上に重ねた情報欄に名札を隠さない（#70）", () => {
  // y：名札の下端、28：名札の高さ、hud：情報欄の下端（どれも街の座標）、floor：名札を下げてよい限度（下端）
  it("情報欄にかからなければ、名札はもとの位置のまま", () => {
    expect(tagBelowHud(190, 28, 100, 420)).toBe(190);
  });

  it("情報欄にかかるなら、名札の上端が情報欄の下端より少し下に来るまで下げる", () => {
    const y = tagBelowHud(190, 28, 200, 420);
    expect(y - 28).toBeGreaterThan(200); // 名札の上端が情報欄より下
    expect(y - 28).toBeLessThanOrEqual(200 + 10); // 下げすぎない
  });

  it("下げるのは限度（店先の上）まで", () => {
    expect(tagBelowHud(190, 28, 600, 420)).toBe(420);
  });

  it("PC など情報欄が街に重ならないとき（下端が街の外）は動かさない", () => {
    expect(tagBelowHud(190, 28, -Infinity, 420)).toBe(190);
  });
});

describe("スマホで、上に重ねた情報欄に住民の名札を隠さない（390px で住民c の名札が「時間帯を進める」に隠れた）", () => {
  const foot = { x: 770, y: 520 }; // 店の立ち位置にいる住民の足元
  it("情報欄にかからなければ、名札は頭の上のまま", () => {
    const y = residentTagY(foot, 28, -Infinity);
    expect(y).toBeLessThan(foot.y - 195); // 頭頂（足元から 195）より上
  });

  it("情報欄にかかるなら、名札の上端が情報欄の下端より下に来るまで下げる", () => {
    const head = residentTagY(foot, 28, -Infinity);
    const hud = head - 10; // 名札の上半分が情報欄に隠れる
    const y = residentTagY(foot, 28, hud);
    expect(y - 28).toBeGreaterThan(hud);
  });

  it("下げても住民の体の上（胸より上）に収め、足元より下には出さない", () => {
    const y = residentTagY(foot, 28, foot.y);
    expect(y).toBeLessThanOrEqual(foot.y - 100);
  });
});
