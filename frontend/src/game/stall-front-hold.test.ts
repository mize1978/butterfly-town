// 屋台の正面を、長押しのまま・商品のクリックで、左右どちらへも歩ける。
// 長押しは、画面の上の指の位置が固定で、人物につれて動くカメラの分だけ行き先も進む（実際の操作と同じ形で確かめる）
import { describe, expect, it } from "vitest";
import { TOWN } from "../test/town";
import { Session } from "./session";

const at = (from: { x: number; y: number }, size = { w: 1375, h: 825 }) => {
  const s = new Session({ ...TOWN, spawn: from });
  s.setViewSize(size); s.tick(1);
  return s;
};

describe("長押しのまま、屋台の正面を端から端まで歩ける", () => {
  const cases = [["右の石畳から左へ", { x: 2200, y: 1900 }, -1], ["右端から左へ", { x: 2200, y: 1960 }, -1], ["正面の右から左へ", { x: 2130, y: 2030 }, -1], ["正面の左から右へ", { x: 850, y: 2030 }, 1]] as const;
  for (const [name, from, dir] of cases) for (const size of [{ w: 1375, h: 825 }, { w: 500, h: 800 }]) {
    // 指の高さ：商品・台・石畳のどこを押していても
    for (const y of [1900, 1950, 1980, 2000, 2040, 2080]) it(`${name}（指の高さ ${y}・画面の幅 ${size.w}）`, () => {
      const s = at(from, size), px = s.sim.pos.x + dir * size.w * 0.32 - s.view.x, py = y - s.view.y;
      let minY = Infinity, t = 0;
      for (; t < 14 && (dir < 0 ? s.sim.pos.x > 820 : s.sim.pos.x < 2080); t += 1 / 60) {
        s.press({ x: s.view.x + px, y: s.view.y + py });
        s.tick(1 / 60);
        if (s.sim.pos.x > 820 && s.sim.pos.x < 2060) minY = Math.min(minY, s.sim.pos.y);
      }
      expect(t).toBeLessThan(13);
      expect(minY).toBeGreaterThan(1980); // 屋台の間の隙間へ上がらない・裏へ回らない
    });
  }
});

describe("屋台の商品をクリックすると、その正面へ歩く", () => {
  for (const from of [{ x: 2200, y: 1900 }, { x: 2130, y: 2030 }, { x: 850, y: 2030 }]) for (const x of [880, 1350, 1830]) for (const y of [1860, 1900, 1950]) {
    it(`(${from.x},${from.y}) から (${x},${y})`, () => {
      const s = at(from);
      s.goTo({ x, y });
      for (let i = 0; i < 60 * 20 && s.sim.target; i++) s.tick(1 / 60);
      expect(Math.abs(s.sim.pos.x - x)).toBeLessThan(40);
      expect(s.sim.pos.y).toBeGreaterThan(1980);
    });
  }
});
