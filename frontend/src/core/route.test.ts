// 屋台・水路・建物の向こうをクリックしても、通れる道を回って着く（2026-12-19 本番・みぜ：屋台付近で、通れそうなのに止まる。
// 短く区切ってクリックすると進めた＝道はあるのに、まっすぐ進んで角で止まっていた）。
// 画面に映る範囲（1375×825 の中央から）で、歩ける地点どうしを 900 組試す。直す前は、屋台付近の約19%が途中で止まった
import { describe, expect, it } from "vitest";
import { TOWN } from "../test/town";
import { findRoute } from "./route";
import { Sim } from "./sim";
import { allowed, DEAD_ZONE, moveAlong, type Point } from "./world";

const G = 12;
function reachable(): Point[] {
  const seen = new Set<string>(), out: Point[] = [], q: [number, number][] = [[Math.round(TOWN.spawn.x / G), Math.round(TOWN.spawn.y / G)]];
  while (q.length) {
    const [i, j] = q.pop()!, k = `${i},${j}`;
    if (seen.has(k) || !allowed(TOWN, i * G, j * G)) continue;
    seen.add(k); out.push({ x: i * G, y: j * G });
    q.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  return out;
}
const walk = (from: Point, to: Point) => {
  const s = new Sim(TOWN); s.pos = { ...from }; s.goTo(to);
  for (let t = 0; t < 60 && s.target; t += 1 / 30) { s.step(1 / 30); if (!allowed(TOWN, s.pos.x, s.pos.y)) throw new Error(`通れない所に入った ${s.pos.x},${s.pos.y}`); }
  return s;
};
const off = (s: Sim, p: Point) => Math.hypot(s.pos.x - p.x, s.pos.y - p.y);

describe("クリックした先まで、道を回って歩く", () => {
  it.each([
    ["赤白の屋台の裏から、屋台の前の通りへ", { x: 1524, y: 1740 }, { x: 1188, y: 2016 }],
    ["屋台の前の通りから、赤白の屋台の裏へ", { x: 1392, y: 2052 }, { x: 1272, y: 1752 }],
    ["緑白の屋台の裏から、前の通りへ", { x: 1752, y: 1752 }, { x: 2028, y: 2016 }],
    ["白い屋台の前から、裏へ", { x: 960, y: 2028 }, { x: 936, y: 1728 }]
  ])("%s", (_name, from, to) => { expect(off(walk(from, to), to)).toBeLessThan(DEAD_ZONE + 1); });

  it("屋台付近の、画面に映る歩ける地点どうしなら、どこからどこへでも着く", () => {
    const all = reachable(), from = all.filter((p) => p.y > 1690 && p.x > 400 && p.x < 2300);
    let r = 5; const rnd = () => (r = (r * 48271) % 2147483647) / 2147483647;
    const failed: string[] = [];
    for (let n = 0; n < 900;) {
      const a = from[(rnd() * from.length) | 0], b = all[(rnd() * all.length) | 0];
      if (Math.abs(a.x - b.x) > 687 || Math.abs(a.y - b.y) > 412) continue;
      n++;
      if (off(walk(a, b), b) > DEAD_ZONE + 1) failed.push(`${a.x},${a.y}→${b.x},${b.y}`);
    }
    expect(failed).toEqual([]);
  }, 60000);

  it("まっすぐ行けるときは、寄り道しない", () => {
    const to = { x: TOWN.spawn.x - 150, y: TOWN.spawn.y };
    expect(findRoute(TOWN, TOWN.spawn, to)).toEqual([to]);
  });

  it("道は、どの区間も足元の円が通れる", () => {
    let p: Point = { x: 1524, y: 1740 };
    for (const q of findRoute(TOWN, p, { x: 1188, y: 2016 })!) {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      expect(moveAlong(TOWN, p, (q.x - p.x) / d, (q.y - p.y) / d, d).blocked).toBe(false);
      p = q;
    }
  });

  it("つながっていない所（工事中の柵の奥など）への道は、無いと返す", () => {
    expect(findRoute(TOWN, TOWN.spawn, { x: 2900, y: 1300 })).toBeNull();
  });

  it("途中の曲がり角では減速せず、目的地の手前だけで減速する", () => {
    const s = new Sim(TOWN); s.pos = { x: 1524, y: 1740 }; s.goTo({ x: 1188, y: 2016 });
    const v: number[] = [];
    while (s.target) { s.step(1 / 60); v.push(s.speedRatio); }
    expect(Math.min(...v.slice(40, -40))).toBeGreaterThan(0.9);
  });

  it("水路など立てない所をクリックして、近くの岸が遠回りのときは、街を回り込まず手前まで歩く", () => {
    const s = new Sim(TOWN); s.pos = { x: 1300, y: 1330 }; // 水路の北の岸
    s.goTo({ x: 1150, y: 1640 }); // 水面（南の岸の方が近い）
    for (let t = 0; t < 30 && s.target; t += 1 / 30) s.step(1 / 30);
    expect(s.pos.y).toBeLessThan(1500);
  });
});
