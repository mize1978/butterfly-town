// 祭りの屋台のまわりの通路を、地点ごとではなく全体でつなぐ（2026-12-11 本番・みぜの画面写真2枚。#98 の後も入れなかった）。
// ① 赤白の屋台の北・水路の角と花鉢の付近 (1410,1724)：西（水路の縁と屋台の屋根の間）へ進めなかった
// ② 白い屋台の北西・水路と花壇の角付近 (695,1762)：東（白い屋台の裏）へ進めなかった
// 絵では、水路の南の縁（y≈1712）と屋台の裏（y≈1790）の間に石畳が続き、白い屋台と赤白の屋台の間（x≈1088〜1135）から
// 屋台の前の通りへ下りられる。屋台の裏を歩くときは、屋根の上の部分（y≤1805）を人物の手前に描き、足元が屋根に隠れるようにする。
// 屋台・鉢・水路の中へは入れない（festival-stalls.test.ts の SOLID も、この通路に合わせて直した）
import { describe, expect, it } from "vitest";
import { allowed, inside, type Point } from "../core/world";
import { WALK_HEIGHT } from "../core/appearance";
import { TOWN } from "../test/town";
import { walkVia } from "../test/loop";
import { Session } from "./session";

const at = (p: Point) => { const s = new Session(TOWN); s.sim.pos = { ...p }; return s; };
function hold(p: Point, angle: number, sec: number): Point {
  const s = at(p), r = (angle * Math.PI) / 180;
  for (let t = 0; t < sec; t += 1 / 60) { s.press({ x: s.sim.pos.x + Math.cos(r) * 300, y: s.sim.pos.y + Math.sin(r) * 300 }); s.tick(1 / 60); }
  return { ...s.sim.pos };
}

const P = {
  one: { x: 1410, y: 1724 }, // ① 赤白の屋台の北・水路の角
  two: { x: 695, y: 1762 }, // ② 白い屋台の北西
  behindWhite: { x: 900, y: 1750 },
  gapTop: { x: 1120, y: 1765 }, // 白い屋台と赤白の屋台の間の上（提灯の下）
  gapMid: { x: 1110, y: 1880 },
  gapBottom: { x: 1110, y: 1975 },
  frontStreet: { x: 1110, y: 2040 },
  behindRed: { x: 1300, y: 1750 },
  redGreenGap: { x: 1615, y: 1850 },
  behindGreen: { x: 1850, y: 1760 },
  eastOfGreen: { x: 2200, y: 1760 },
  plaza: { x: 1700, y: 1650 },
  westRoad: { x: 440, y: 1900 }
} as const;

// 立てない所（屋台の本体・鉢・水路）。足元の点がこの中に来たら通り抜けている
const SOLID = [
  { name: "白い屋台", x0: 700, x1: 1035, y0: 1805, y1: 1975 },
  { name: "赤白の屋台", x0: 1215, x1: 1530, y0: 1805, y1: 1975 },
  { name: "緑白の屋台", x0: 1670, x1: 2110, y0: 1805, y1: 1975 },
  { name: "白い屋台の右の樽の花", x0: 995, x1: 1080, y0: 1935, y1: 1985 },
  { name: "赤白の屋台の左の鉢と街灯", x0: 1150, x1: 1225, y0: 1940, y1: 1988 },
  { name: "水路（屋台の裏）", x0: 880, x1: 1380, y0: 1560, y1: 1700 }
];
const inSolid = (p: Point) => SOLID.find((z) => p.x >= z.x0 && p.x <= z.x1 && p.y >= z.y0 && p.y <= z.y1)?.name ?? null;

// 出現位置から、足元の円が通れる所を 4px の格子でたどる（クリックでも長押しでも、ここに無い所へは行けない）
function reachable(): (p: Point) => boolean {
  const G = 4, W = Math.ceil(TOWN.size.width / G), H = Math.ceil(TOWN.size.height / G);
  const seen = new Uint8Array(W * H), q: number[] = [];
  const s = Math.round(TOWN.spawn.y / G) * W + Math.round(TOWN.spawn.x / G); seen[s] = 1; q.push(s);
  while (q.length) {
    const c = q.pop()!, i = c % W, j = (c / W) | 0;
    for (const [a, b] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
      if (a < 0 || b < 0 || a >= W || b >= H || seen[b * W + a] || !allowed(TOWN, a * G, b * G)) continue;
      seen[b * W + a] = 1; q.push(b * W + a);
    }
  }
  return (p) => seen[Math.round(p.y / G) * W + Math.round(p.x / G)] === 1;
}

describe("祭りの屋台のまわりの通路が、全体でつながっている", () => {
  it("見えている石畳の地点に、出現位置から足元の円が届く", () => {
    const ok = reachable();
    for (const [name, p] of Object.entries(P)) expect(ok(p), name).toBe(true);
  });

  it("① から水路の縁を西へ、屋台の裏を通って ② まで、クリックで行き来できる", () => {
    const s = at(P.one);
    expect(walkVia(s, [P.behindRed, P.gapTop, P.behindWhite, P.two])).toBeNull();
    expect(walkVia(s, [P.behindWhite, P.gapTop, P.behindRed, P.one])).toBeNull();
  });

  it("屋台の裏から、白い屋台と赤白の屋台の間を下りて屋台の前の通りへ出られ、戻れる", () => {
    const s = at(P.gapTop);
    expect(walkVia(s, [P.gapMid, P.gapBottom, P.frontStreet])).toBeNull();
    expect(walkVia(s, [P.gapBottom, P.gapMid, P.gapTop, P.one])).toBeNull();
  });

  it("緑白の屋台の裏から、赤白と緑白の間・屋台の前の通り・広場・東の通りへ行き来できる", () => {
    const s = at(P.behindGreen);
    expect(walkVia(s, [P.redGreenGap, { x: 1610, y: 2040 }, P.frontStreet])).toBeNull();
    expect(walkVia(s, [{ x: 1610, y: 2040 }, P.redGreenGap, P.behindGreen, P.eastOfGreen, P.behindGreen, P.plaza])).toBeNull();
  });

  it("長押しでも通り抜けられる（② から東へ、① から西へ、間を上下へ）", () => {
    expect(hold(P.two, 0, 8).x, "② から右").toBeGreaterThan(1350);
    expect(hold(P.one, 180, 8).x, "① から左").toBeLessThan(760);
    expect(hold({ x: 1110, y: 1790 }, 90, 4).y, "間を下へ").toBeGreaterThan(2010);
    expect(hold(P.frontStreet, 270, 4).y, "間を上へ").toBeLessThan(1800);
  });

  it("通路のどこから、どの向きへ長押ししても、屋台・鉢・水路に入らない", () => {
    for (const [name, p] of Object.entries(P)) {
      for (let a = 0; a < 360; a += 45) {
        const s = at(p), r = (a * Math.PI) / 180;
        for (let t = 0; t < 3; t += 1 / 60) {
          s.press({ x: s.sim.pos.x + Math.cos(r) * 300, y: s.sim.pos.y + Math.sin(r) * 300 }); s.tick(1 / 60);
          const hit = inSolid(s.sim.pos);
          if (hit) throw new Error(`${name} から ${a}° に長押し → ${hit} に入った (${Math.round(s.sim.pos.x)},${Math.round(s.sim.pos.y)})`);
        }
      }
    }
  }, 60000);

  it("屋台の本体・鉢・水路の中には立てない", () => {
    for (const z of SOLID) for (let x = z.x0 + 6; x <= z.x1 - 6; x += 12) for (let y = z.y0 + 6; y <= z.y1 - 6; y += 12) expect(allowed(TOWN, x, y), `${z.name} ${x},${y}`).toBe(false);
  });

  it("屋台の裏では、3つの屋根の上の部分が人物の手前に描かれる（足元が屋根に隠れる）", () => {
    const roofs = { 白: { x: 874, y: 1720 }, 赤白: { x: 1300, y: 1735 }, 緑白: { x: 1820, y: 1740 } };
    for (const [name, p] of Object.entries(roofs)) expect(TOWN.foreground.some((f) => inside(p.x, p.y, f)), name).toBe(true);
  });

  it("屋台の前の通りや屋台の間に立つ人物には、屋根の手前の絵がかからない", () => {
    const roofPolys = TOWN.foreground.filter((f) => f.some(([x, y]) => y > 1650 && y < 1850 && x > 600 && x < 2100));
    // 屋台の前の通りでいちばん奥に立ったときの頭の高さより、屋根の手前の絵は上で終わる
    const frontHead = 2000 + 12 - WALK_HEIGHT;
    for (const f of roofPolys) expect(Math.max(...f.map(([, y]) => y))).toBeLessThanOrEqual(frontHead);
    // 屋台の間（白と赤白・赤白と緑白）に立つ人物の幅（±30）には、屋根の手前の絵がかからない
    for (const g of [P.gapMid, P.redGreenGap]) for (const f of roofPolys) {
      const xs = f.map(([x]) => x);
      expect(Math.max(...xs) < g.x - 30 || Math.min(...xs) > g.x + 30, `${g.x},${g.y}`).toBe(true);
    }
  });
});
