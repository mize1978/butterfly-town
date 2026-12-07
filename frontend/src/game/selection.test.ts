// #45 街の中の「選択」の状態（タップして選んでいる場所・話せる距離にいる場所）を Session から分けたもの
import { describe, expect, it } from "vitest";
import { SHOP, type Spot } from "./errand";
import { nearestSpot, Selection } from "./selection";
import { TALK_RANGE } from "./sample-resident";

const at = (id: Spot["id"], x: number, y: number, range?: number): Spot => ({ id, name: String(id), pos: { x, y }, hit: { x: 0, y: 0, w: 0, h: 0 }, range });
const a = at("resident-a", 100, 100), c = at("resident-c", 150, 100);

describe("nearestSpot", () => {
  it("話せる距離の中で一番近い場所。届かなければ null", () => {
    expect(nearestSpot({ x: 140, y: 100 }, [a, c])).toBe("resident-c");
    expect(nearestSpot({ x: 100 + TALK_RANGE + 1, y: 100 }, [a])).toBeNull();
    expect(nearestSpot({ x: 0, y: 0 }, [at("shop", 30, 0, 20)])).toBeNull(); // 場所ごとの距離（range）を使う
    expect(nearestSpot(SHOP.pos, [SHOP])).toBe("shop");
  });
});

describe("Selection", () => {
  it("選ぶ・外す。変わったときだけ true", () => {
    const s = new Selection();
    expect(s.select("resident-a")).toBe(true);
    expect(s.select("resident-a")).toBe(false);
    expect(s.selected).toBe("resident-a");
    expect(s.select(null)).toBe(true);
    expect(s.selected).toBeNull();
  });

  it("近くの場所を測り直す。変わったときだけ true。選んだ場所の距離を離れたら選択も外す", () => {
    const s = new Selection();
    s.select("resident-c");
    expect(s.updateNear({ x: 140, y: 100 }, [a, c])).toBe(true);
    expect([s.near, s.selected]).toEqual(["resident-c", "resident-c"]);
    expect(s.updateNear({ x: 140, y: 100 }, [a, c])).toBe(false);
    expect(s.updateNear({ x: 90, y: 100 }, [a, c])).toBe(true);
    expect([s.near, s.selected]).toEqual(["resident-a", null]);
  });

  it("街から無くなった場所の選択を外す", () => {
    const s = new Selection();
    s.select("resident-c");
    s.prune([a, c]);
    expect(s.selected).toBe("resident-c");
    s.prune([a]);
    expect(s.selected).toBeNull();
  });
});
