// 祭りの屋台の正面（商品が見える側）の石畳を、左右どちらへもまっすぐ歩ける
// （2026-12-19 みぜ：屋台の右側から正面を左へ歩けなかった。右側の石畳と正面の通りが、地図の上でつながっていなかった）
import { describe, expect, it } from "vitest";
import { TOWN } from "../test/town";
import { findRoute, routeLength } from "./route";
import { Sim } from "./sim";
import { allowed, type Point } from "./world";

const RIGHT: Point[] = [{ x: 2200, y: 1900 }, { x: 2240, y: 1960 }, { x: 2160, y: 1980 }, { x: 2130, y: 2040 }]; // 屋台の右側
const LEFT: Point[] = [{ x: 900, y: 2040 }, { x: 850, y: 2010 }, { x: 620, y: 2005 }]; // 正面の左端
const FRONT = 1985; // 屋台の台・鉢の足元より手前

function walk(from: Point, to: Point, how: "click" | "hold") {
  const s = new Sim({ ...TOWN, spawn: from });
  const path: Point[] = [s.pos];
  if (how === "click") s.goTo(to);
  for (let i = 0; i < 60 * 40; i++) {
    if (how === "hold") { // 指は画面の中にあるので、人物から 600 より先は押せない
      const d = gap(s.pos, to), k = Math.min(1, 600 / Math.max(d, 1));
      s.press({ x: s.pos.x + (to.x - s.pos.x) * k, y: s.pos.y + (to.y - s.pos.y) * k });
    }
    s.step(1 / 60);
    path.push(s.pos);
    if (how === "click" ? !s.target : s.stillFor > 0.5) break;
  }
  return { end: s.pos, path };
}
const gap = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

describe("屋台の正面を、左右どちらへも歩ける", () => {
  for (const how of ["click", "hold"] as const) {
    for (const r of RIGHT) for (const l of LEFT) for (const [from, to] of [[r, l], [l, r]]) {
      it(`${how === "click" ? "クリック" : "長押し"}：(${from.x},${from.y}) → (${to.x},${to.y})`, () => {
        const { end, path } = walk(from, to, how);
        expect(gap(end, to)).toBeLessThan(12);
        // 屋台の幅（x 700〜2090）では、ずっと正面の石畳の上にいる（裏や上の広場へ回り込まない）
        expect(Math.min(...path.filter((p) => p.x > 700 && p.x < 2090).map((p) => p.y))).toBeGreaterThanOrEqual(FRONT);
      });
    }
  }

  it("正面の道のりは、ほぼまっすぐの距離", () => {
    for (const r of RIGHT) for (const l of LEFT) expect(routeLength(r, findRoute(TOWN, r, l)!)).toBeLessThan(gap(r, l) * 1.08);
  });

  it("屋台のすぐ前（商品のすぐ手前）の石畳に立てる", () => {
    for (const x of [780, 900, 1100, 1300, 1450, 1600, 1800, 1900]) expect(allowed(TOWN, x, 1998), `x=${x}`).toBe(true);
  });

  it("屋台の台・鉢・街灯・植え込みの上には立てない", () => {
    const solid: [string, number, number][] = [
      ["白い屋台", 850, 1960], ["白い屋台の鉢", 1010, 1965], ["ひまわり", 715, 1960], ["赤白の屋台", 1350, 1960], ["赤白の屋台の右の鉢", 1540, 1965],
      ["緑の屋台の花箱", 1690, 1975], ["緑の屋台", 1830, 1960], ["緑の屋台の右の鉢", 1980, 1970], ["右の鉢2", 2025, 1975], ["街灯", 2070, 1965], ["街灯の右の鉢", 2100, 1960],
      ["右の鉢", 2312, 1960], ["右下の植え込み", 2260, 2060], ["右下の植え込み2", 2215, 2080], ["左下の植え込み", 740, 2070], ["左下の植え込み2", 780, 2080]
    ];
    for (const [name, x, y] of solid) expect(allowed(TOWN, x, y), name).toBe(false);
  });
});
