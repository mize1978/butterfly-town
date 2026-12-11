// 祭りの屋台のまわり（2026-12-11 本番で、見えている石畳へ進めなかった3地点。みぜの画面写真4枚から特定）。
// 1. 白い屋台の正面の左寄り (816,2016)：左・左上・上へ進めなかった。屋台の前の通り（p11）と左の石畳（p9）のつなぎ目が、
//    足元の円より狭く（p9 の高さ 32・角で円が引っかかる）、絵に見えている屋台の前の石畳（y 1985〜2045）より狭かった
// 2. 白い屋台の左上・街灯の右 (622,1792)：右・右下へ進めなかった。水路の縁石と白い屋台の屋根の左端の間の石畳が、歩ける範囲の外だった
// 3. 赤白／緑白の屋台の北・広場の南西の角 (1586,1713)：左へ進めなかった。水路の角の鉢と赤白の屋台の屋根の間の石畳が外だった
// どの地点も、上下左右・斜めから近づいて、逆方向にも戻れることを確かめる。屋台・花壇・鉢・水路の中へは入れない
import { describe, expect, it } from "vitest";
import { allowed, type Point } from "../core/world";
import { TOWN } from "../test/town";
import { walkVia } from "../test/loop";
import { Session } from "./session";

const at = (p: Point) => { const s = new Session(TOWN); s.sim.pos = { ...p }; return s; };
// 長押しで、angle（度・画面の向き。0＝右、90＝下）の方へ sec 秒歩き続けた後の位置
function hold(p: Point, angle: number, sec = 1.2): Point {
  const s = at(p), r = (angle * Math.PI) / 180;
  for (let t = 0; t < sec; t += 1 / 60) { s.press({ x: s.sim.pos.x + Math.cos(r) * 300, y: s.sim.pos.y + Math.sin(r) * 300 }); s.tick(1 / 60); }
  return { ...s.sim.pos };
}
const DIRS = [0, 45, 90, 135, 180, 225, 270, 315];

// 入ってはいけない所（足元の点がこの中に来たら、屋台・花壇・鉢・水路を通り抜けている）。
// 屋台の屋根の裏（水路の縁と屋台の裏の間）は、絵の石畳がつながる通路にした（festival-lanes.test.ts）。屋根の上の部分を人物の手前に描く
const SOLID: readonly { name: string; x0: number; x1: number; y0: number; y1: number }[] = [
  { name: "白い屋台", x0: 700, x1: 1040, y0: 1800, y1: 1975 },
  { name: "赤白の屋台", x0: 1240, x1: 1530, y0: 1790, y1: 1975 },
  { name: "緑白の屋台", x0: 1690, x1: 2120, y0: 1790, y1: 1975 },
  // 白い屋台と赤白の屋台の間は、樽と鉢の間（x≈1088〜1135）が通路（festival-lanes.test.ts）。立てないのは樽と鉢と街灯の根元
  { name: "白い屋台の右の樽の花", x0: 995, x1: 1080, y0: 1935, y1: 1985 },
  { name: "赤白の屋台の左の鉢と街灯", x0: 1150, x1: 1225, y0: 1940, y1: 1988 },
  { name: "街灯の下の鉢とひまわりのバケツ", x0: 500, x1: 690, y0: 1845, y1: 1980 },
  { name: "水路（白い屋台の裏）", x0: 880, x1: 1380, y0: 1560, y1: 1695 },
  { name: "水路の縁の花壇（白い屋台の左上）", x0: 660, x1: 860, y0: 1610, y1: 1690 },
  { name: "水路の角の鉢（広場の南西）", x0: 1445, x1: 1520, y0: 1630, y1: 1684 },
  { name: "屋台の前の茂み", x0: 430, x1: 760, y0: 2050, y1: 2098 }
];
const inSolid = (p: Point) => SOLID.find((z) => p.x >= z.x0 && p.x <= z.x1 && p.y >= z.y0 && p.y <= z.y1)?.name ?? null;

const SPOTS = {
  whiteFront: { x: 816, y: 2016 }, // 1枚目・2枚目：白い屋台の正面の左寄り
  whiteUpperLeft: { x: 622, y: 1792 }, // 4枚目：白い屋台の左上・街灯の右
  plazaSouthWest: { x: 1586, y: 1713 } // 1枚目：赤白／緑白の屋台の北・広場の南西の角
} as const;

describe("祭りの屋台のまわりの石畳を、見えているとおりに歩ける", () => {
  it("3地点とも、足元の円が立てる", () => {
    for (const [name, p] of Object.entries(SPOTS)) expect(allowed(TOWN, p.x, p.y), name).toBe(true);
  });

  it("白い屋台の正面から、左（屋台の前の石畳を西へ）・左上へ進め、左の通りから戻れる", () => {
    expect(hold(SPOTS.whiteFront, 180).x, "左").toBeLessThan(SPOTS.whiteFront.x - 120);
    expect(hold(SPOTS.whiteFront, 225).x, "左上").toBeLessThan(SPOTS.whiteFront.x - 60);
    const s = at(SPOTS.whiteFront);
    expect(walkVia(s, [{ x: 620, y: 2005 }, { x: 450, y: 1990 }, { x: 440, y: 1900 }])).toBeNull(); // 屋台の前 → 鉢の前 → 左の通り
    expect(walkVia(s, [{ x: 450, y: 1995 }, { x: 700, y: 2010 }, SPOTS.whiteFront, { x: 1000, y: 2030 }])).toBeNull(); // 逆方向
  });

  it("白い屋台の左上から、右（水路の縁石と屋根の左端の間）へ進め、戻れる", () => {
    expect(hold(SPOTS.whiteUpperLeft, 0).x, "右").toBeGreaterThan(SPOTS.whiteUpperLeft.x + 40);
    expect(hold(SPOTS.whiteUpperLeft, 315).x, "右上").toBeGreaterThan(SPOTS.whiteUpperLeft.x + 60);
    const s = at(SPOTS.whiteUpperLeft);
    expect(walkVia(s, [{ x: 720, y: 1722 }])).toBeNull();
    expect(walkVia(s, [SPOTS.whiteUpperLeft, { x: 560, y: 1700 }, { x: 720, y: 1722 }])).toBeNull();
  });

  it("広場の南西の角から、左（水路の角の鉢と赤白の屋台の屋根の間）へ進め、戻れる", () => {
    expect(hold(SPOTS.plazaSouthWest, 180).x, "左").toBeLessThan(SPOTS.plazaSouthWest.x - 80);
    const s = at(SPOTS.plazaSouthWest);
    expect(walkVia(s, [{ x: 1440, y: 1718 }])).toBeNull();
    expect(walkVia(s, [SPOTS.plazaSouthWest, { x: 1620, y: 1800 }, { x: 1610, y: 2040 }, { x: 1440, y: 1718 }])).toBeNull(); // 屋台の間を下りて、戻って上がる
  });

  it("3地点のどこから、どの向きへ長押ししても、屋台・花壇・鉢・水路に入らない", () => {
    for (const [name, p] of Object.entries(SPOTS)) {
      for (const a of DIRS) {
        const s = at(p), r = (a * Math.PI) / 180;
        for (let t = 0; t < 4; t += 1 / 60) {
          s.press({ x: s.sim.pos.x + Math.cos(r) * 300, y: s.sim.pos.y + Math.sin(r) * 300 }); s.tick(1 / 60);
          const hit = inSolid(s.sim.pos);
          if (hit) throw new Error(`${name} から ${a}° に長押し → ${hit} に入った (${Math.round(s.sim.pos.x)},${Math.round(s.sim.pos.y)})`);
        }
      }
    }
  }, 30000);

  it("屋台・花壇・鉢・水路の中には立てない", () => {
    for (const z of SOLID) {
      for (let x = z.x0 + 6; x <= z.x1 - 6; x += 12) for (let y = z.y0 + 6; y <= z.y1 - 6; y += 12) expect(allowed(TOWN, x, y), `${z.name} ${x},${y}`).toBe(false);
    }
  });
});
