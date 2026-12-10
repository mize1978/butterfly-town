// 工事中の柵（街の絵の右上・「工事中」の札の付いた柵。脚の根元は y≈445〜460、x≈2660〜2950）。
// 2026-12-10 本番で、柵の方へ歩くと足元が柵の脚の間（y≈457）まで入り、人物が柵に重なって柵の中に立つように見えた。
// 柵の手前の石畳の上端が、柵の根元と同じ線（y=445）だったため。
// ここでは、クリック移動（goTo）・長押し（press）・斜めの長押しで、柵の手前・柵の左の上り口・右端から柵の方へ向かっても、
// 足元が柵の帯（柵の根元より奥）にも、柵の奥の工事区画にも入らないことを確かめる。
// 柵の左の上り口（裏道の東の上り口）は、通常の一周の道なので通れるまま（loop.test.ts）。
import { describe, expect, it } from "vitest";
import type { Point } from "../core/world";
import { TOWN } from "../test/town";
import { LOOP, walkVia } from "../test/loop";
import { Session } from "./session";

type Box = { x0: number; x1: number; y0: number; y1: number; name: string };
const FENCE_FRONT = 485; // 足元はこれより手前（下）に立つ。柵の根元（y≈445〜460）から足元の円がかからない距離
const ZONES: Box[] = [
  { name: "柵の帯（脚の間・根元より奥）", x0: 2655, x1: 2960, y0: 340, y1: FENCE_FRONT },
  { name: "柵の奥の工事区画", x0: 2690, x1: 2960, y0: 100, y1: 340 }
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
function startAt(p: Point): Session {
  const s = new Session(TOWN);
  expect(walkVia(s, [LOOP.shopFront, LOOP.rightRoad, LOOP.shopsEast, LOOP.shopsCorner, LOOP.cornerEast])).toBeNull();
  if (p !== LOOP.cornerEast) expect(walkVia(s, [p]), `${p.x},${p.y} へ`).toBeNull();
  return s;
}

const STARTS: [string, Point][] = [
  ["柵の手前の広い所", LOOP.cornerEast],
  ["柵の左の上り口", LOOP.alleyGate],
  ["柵の手前の左", { x: 2640, y: 520 }],
  ["柵の手前の右端", { x: 2830, y: 530 }]
];
// 柵と工事区画の上を 40 ごとに選ぶ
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
  });

  it.each(STARTS)("%s から、柵と工事区画を長押ししても（押している方へ歩き続ける）入らない", (_, from) => {
    const bad: string[] = [];
    for (const p of TARGETS.filter((_, i) => i % 3 === 0)) {
      const s = startAt(from);
      s.press(p);
      const hit = trace(s, 4);
      s.release();
      if (hit) bad.push(`→(${p.x},${p.y}) ${hit}`);
    }
    expect(bad).toEqual([]);
  });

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
  });

  it("柵の左の上り口から裏道へは、今までどおり上がれる（通常の一周）", () => {
    const s = startAt(LOOP.cornerEast);
    expect(walkVia(s, [LOOP.alleyGate, LOOP.alleyEast, LOOP.alleyWest])).toBeNull();
  });
});
