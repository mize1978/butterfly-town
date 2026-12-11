// 工事中の柵（街の絵の右上・「工事中」の札の付いた柵。脚の根元は y≈445〜460、x≈2660〜2950）。
// 2026-12-10 本番で、柵の方へ歩くと足元が柵の脚の間（y≈457）まで入り、人物が柵に重なって柵の中に立つように見えた。
// 柵の手前の石畳の上端が、柵の根元と同じ線（y=445）だったため。
// ここでは、クリック移動（goTo）・長押し（press）・斜めの長押しで、柵の手前・左・右端と、柵の奥の曲がり道の行き止まりから柵の方へ向かっても、
// 足元が柵の帯（柵の根元より奥）にも、柵の左支柱と商店の間の隙間にも、柵の奥の工事区画にも入らないことを確かめる。
// 2026-12-11：柵の左支柱と商店の間（裏道の東の上り口だった所）も通れなくした。裏道へは西の下り道からだけ入る（loop.test.ts）
import { describe, expect, it } from "vitest";
import { allowed, type Point } from "../core/world";
import { TOWN } from "../test/town";
import { LOOP, walkVia } from "../test/loop";
import { Session } from "./session";

type Box = { x0: number; x1: number; y0: number; y1: number; name: string };
const FENCE_FRONT = 485; // 足元はこれより手前（下）に立つ。柵の根元（y≈445〜460）から足元の円がかからない距離
const ZONES: Box[] = [
  { name: "柵の帯（脚の間・根元より奥）", x0: 2655, x1: 2960, y0: 340, y1: FENCE_FRONT },
  { name: "柵の奥の工事区画", x0: 2690, x1: 2960, y0: 100, y1: 340 },
  { name: "柵の左支柱と商店の間の隙間", x0: 2600, x1: 2655, y0: 320, y1: FENCE_FRONT }
];
const inZone = (p: Point) => ZONES.find((z) => p.x >= z.x0 && p.x <= z.x1 && p.y >= z.y0 && p.y < z.y1);

// 歩いた跡のうち、柵の帯・工事区画に入った最初の地点（入らなければ null）
function trace(s: Session, seconds: number, onTick?: (t: number) => void): string | null {
  for (let t = 0; t < seconds; t += 1 / 60) {
    onTick?.(t);
    s.tick(1 / 60);
    const z = inZone(s.sim.pos);
    if (z) return `${z.name} (${Math.round(s.sim.pos.x)}, ${Math.round(s.sim.pos.y)})`;
  }
  return null;
}
// 出発点に人物を置く（出発点は立てる石畳の上で、店先から歩いて着けること自体は下の「一周」のテストで確かめる。
// 毎回歩かせると CI のカバレッジ計測つきでは時間がかかりすぎるため、置いて始める）
function startAt(p: Point): Session {
  expect(allowed(TOWN, p.x, p.y), `${p.x},${p.y} は立てる`).toBe(true);
  const s = new Session(TOWN);
  s.sim.pos = { ...p };
  return s;
}

const STARTS: [string, Point][] = [
  ["柵の手前の広い所", LOOP.cornerEast],
  ["柵の奥の曲がり道の行き止まり（裏道の東の端から下りた所）", { x: 2640, y: 290 }],
  ["柵の手前の左", { x: 2640, y: 520 }],
  ["柵の手前の右端", { x: 2830, y: 530 }]
];
// 柵と工事区画の上を 40 ごとに選ぶ（長押しは壁に押し続けると重いので、5 つに 1 つ）。
// 壁に押し続ける操作は縁に沿う向きを毎フレーム探すので、カバレッジ計測つきの CI でも収まるよう時間の上限を 30 秒にする
const TARGETS: Point[] = [];
for (let x = 2620; x <= 2980; x += 40) for (let y = 120; y <= 480; y += 40) TARGETS.push({ x, y });

describe("工事中の柵：柵と両端から工事区画へ入れない", () => {
  it.each(STARTS)("%s から、柵と工事区画をクリックしても（目的地へ歩く）入らない", (_, from) => {
    const bad: string[] = [];
    for (const p of TARGETS) {
      const s = startAt(from);
      s.goTo(p);
      const hit = trace(s, 8);
      if (hit) bad.push(`→(${p.x},${p.y}) ${hit}`);
    }
    expect(bad).toEqual([]);
  }, 30000);

  it.each(STARTS)("%s から、柵と工事区画を長押ししても（押している方へ歩き続ける）入らない", (_, from) => {
    const bad: string[] = [];
    for (const p of TARGETS.filter((_, i) => i % 5 === 0)) {
      const s = startAt(from);
      s.press(p);
      const hit = trace(s, 3);
      s.release();
      if (hit) bad.push(`→(${p.x},${p.y}) ${hit}`);
    }
    expect(bad).toEqual([]);
  }, 30000);

  it.each(STARTS)("%s から、斜め（左上〜右上の 8 方向）に長押ししても入らない", (_, from) => {
    const bad: string[] = [];
    for (let deg = -165; deg <= -15; deg += 150 / 7) {
      const s = startAt(from), a = (deg * Math.PI) / 180;
      // 押している地点を人物の 300 先に置き続ける（指を離さずに斜めへ引きずる操作）
      const hit = trace(s, 4, () => s.press({ x: s.sim.pos.x + Math.cos(a) * 300, y: s.sim.pos.y + Math.sin(a) * 300 }));
      s.release();
      if (hit) bad.push(`${Math.round(deg)}° ${hit}`);
    }
    expect(bad).toEqual([]);
  }, 30000);

  it("店先から柵の手前へ歩いて着け、柵の手前から裏道の東の端へは上がれない（裏道へは西の下り道から）", () => {
    const front = STARTS.filter(([, p]) => p.y > 400);
    for (const [name, p] of front) expect(walkVia(new Session(TOWN), [LOOP.shopFront, LOOP.rightRoad, LOOP.shopsEast, LOOP.shopsCorner, LOOP.cornerEast, p]), name).toBeNull();
    const s = new Session(TOWN);
    expect(walkVia(s, [LOOP.shopFront, LOOP.rightRoad, LOOP.shopsEast, LOOP.shopsCorner, LOOP.cornerEast])).toBeNull();
    expect(walkVia(s, [LOOP.alleyEast], 6), "柵の手前 → 裏道の東の端").toEqual(LOOP.alleyEast);
  }, 20000);

  it("裏道の東の端から、曲がり道の行き止まり（柵の上）までは歩けて、その先の柵の手前へは下りられない", () => {
    const s = new Session(TOWN);
    s.sim.pos = { ...LOOP.alleyEast };
    expect(walkVia(s, [{ x: 2640, y: 290 }])).toBeNull();
    expect(walkVia(s, [LOOP.cornerEast], 6), "行き止まり → 柵の手前").toEqual(LOOP.cornerEast);
  });
});
