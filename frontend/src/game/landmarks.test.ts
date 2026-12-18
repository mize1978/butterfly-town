// 全体図（地図）に出す場所：いまここ・修理店・作業台・商店・上の道の入口（商店の左の坂道）・祭りの通り・工事中の出口。部品の場所は探す楽しみとして出さない
import { describe, expect, it } from "vitest";
import { allowed, walkableAt } from "../core/world";
import { TOWN } from "../test/town";
import { accept, BENCH, collect, PART_IDS, PARTS, SHOP, START } from "./errand";
import { LOOP } from "../test/loop";
import { directionWord, LANDMARKS, mapPoint, nextStop, stopHint } from "./landmarks";

describe("全体図に出す場所", () => {
  it("修理店・作業台・商店・裏道の入口・祭りの通り・工事中の出口を出し、部品は出さない", () => {
    expect(LANDMARKS.map((l) => l.name)).toEqual(["スクーター修理", "作業台", "商店（パン屋・花屋・雑貨屋）", "上の道の入口（商店の左の坂道）", "祭りの通り", "工事中の出口"]);
    for (const id of PART_IDS) {
      expect(LANDMARKS.some((l) => l.name.includes(PARTS[id].name)), id).toBe(false);
      for (const l of LANDMARKS) expect(Math.hypot(l.at.x - PARTS[id].pos.x, l.at.y - PARTS[id].pos.y), `${l.name}・${id}`).toBeGreaterThan(150);
    }
  });

  it("修理店・作業台の印は、話せる位置（店先・作業台の前）に置く", () => {
    expect(LANDMARKS[0].at).toEqual(SHOP.pos);
    expect(LANDMARKS[1].at).toEqual(BENCH.pos);
  });

  it("どの印も街の中にあり、祭りの通りは歩ける石畳の上、工事中の出口は通れない柵の先", () => {
    for (const l of LANDMARKS) {
      expect(l.at.x).toBeGreaterThan(0); expect(l.at.x).toBeLessThan(TOWN.size.width);
      expect(l.at.y).toBeGreaterThan(0); expect(l.at.y).toBeLessThan(TOWN.size.height);
    }
    const at = (name: string) => LANDMARKS.find((l) => l.name === name)!.at;
    expect(allowed(TOWN, at("祭りの通り").x, at("祭りの通り").y)).toBe(true);
    expect(allowed(TOWN, at("上の道の入口（商店の左の坂道）").x, at("上の道の入口（商店の左の坂道）").y)).toBe(true);
    expect(walkableAt(TOWN, at("工事中の出口").x, at("工事中の出口").y)).toBe(false);
  });

  it("街の座標を、全体図の上の位置（左上からの割合 %）に変える", () => {
    expect(mapPoint(TOWN, { x: 0, y: 0 })).toEqual({ left: 0, top: 0 });
    expect(mapPoint(TOWN, { x: TOWN.size.width / 2, y: TOWN.size.height })).toEqual({ left: 50, top: 100 });
  });
});

// 開始直後に修理屋の場所が分かるように：依頼の進み具合から「次の行き先」を決め、案内文と地図の印に使う
describe("次の行き先（nextStop）と、その方向（directionWord）", () => {
  // 裏道へは商店の通りの西の下り道からだけ入れる（2026-12-11）。部品を集める間は、その入口を指す
  it("依頼を受ける前は修理屋、部品を集める間は上の道の入口（商店の左の坂道）、4つそろったら作業台、直した後は無し", () => {
    expect(nextStop(START)?.name).toBe("スクーター修理");
    const taken = accept(START).next;
    expect(nextStop(taken)?.name).toBe("上の道の入口（商店の左の坂道）");
    expect(nextStop(taken)?.at).toEqual(LOOP.westLane);
    // 裏道に入った後は、入口へ戻るような案内を出さない（部品は裏道の中にある）
    expect(stopHint({ x: 1800, y: 157 }, taken)).toBeNull();
    expect(stopHint(LOOP.shopFront, taken)).toMatch(/^次は上の道の入口（商店の左の坂道）：/);
    const all = PART_IDS.reduce((r, id) => collect(r, id).next, taken);
    expect(nextStop(all)?.name).toBe("作業台");
    expect(nextStop({ ...all, done: true })).toBeNull();
  });

  it("方向は画面の向き（上＝奥）で8方向", () => {
    const o = { x: 1000, y: 1000 };
    expect(directionWord(o, { x: 1000, y: 500 })).toBe("上");
    expect(directionWord(o, { x: 500, y: 500 })).toBe("左上");
    expect(directionWord(o, { x: 1500, y: 1000 })).toBe("右");
    expect(directionWord(o, { x: 1000, y: 1600 })).toBe("下");
  });

  it("出発地点から見て、修理屋は左上にある（開始直後の案内）", () => {
    expect(directionWord(TOWN.spawn, SHOP.pos)).toBe("左上");
    expect(stopHint(TOWN.spawn, START)).toBe("次はスクーター修理：すぐそばの左上です。「地図」で場所を確かめられます。");
    expect(stopHint({ x: 1450, y: 2000 }, START)).toBe("次はスクーター修理：いまいる場所の上です。「地図」で場所を確かめられます。");
  });

  it("話せる距離まで近づいたら、方向の案内は出さない", () => {
    expect(stopHint({ x: SHOP.pos.x + 50, y: SHOP.pos.y + 40 }, START)).toBeNull();
  });
});
