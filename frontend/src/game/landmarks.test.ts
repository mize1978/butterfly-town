// 全体図（地図）に出す場所：いまここ・修理店・作業台・商店・祭りの通り・工事中の出口。部品の場所は探す楽しみとして出さない
import { describe, expect, it } from "vitest";
import { allowed, walkableAt } from "../core/world";
import { TOWN } from "../test/town";
import { BENCH, PART_IDS, PARTS, SHOP } from "./errand";
import { LANDMARKS, mapPoint } from "./landmarks";

describe("全体図に出す場所", () => {
  it("修理店・作業台・商店・祭りの通り・工事中の出口を出し、部品は出さない", () => {
    expect(LANDMARKS.map((l) => l.name)).toEqual(["スクーター修理", "作業台", "商店（パン屋・花屋・雑貨屋）", "祭りの通り", "工事中の出口"]);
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
    expect(allowed(TOWN, LANDMARKS[3].at.x, LANDMARKS[3].at.y)).toBe(true);
    expect(walkableAt(TOWN, LANDMARKS[4].at.x, LANDMARKS[4].at.y)).toBe(false);
  });

  it("街の座標を、全体図の上の位置（左上からの割合 %）に変える", () => {
    expect(mapPoint(TOWN, { x: 0, y: 0 })).toEqual({ left: 0, top: 0 });
    expect(mapPoint(TOWN, { x: TOWN.size.width / 2, y: TOWN.size.height })).toEqual({ left: 50, top: 100 });
  });
});
