// テスト用：一周できる街の道順（論理座標＝街の絵「蝶の町、工事中の新道」の画素）。
// 一周：修理店の店先から右の道を上がり、商店の通り（パン屋・花屋・雑貨屋の前）を東から西へ → 左の大通り → 作業場（修理店の左）→ 店先へ戻る。
// 裏道（商店の裏）へは、商店の通りの西の下り道からだけ上がる（2026-12-11 から。工事中の柵の左は通れない）。
// 部品は裏道を西から東へ拾い、西の下り道へ戻って作業場へ行く
import type { Point } from "../core/world";
import type { Session } from "../game/session";

export const LOOP = {
  shopFront: { x: 1460, y: 1260 }, // スクーター修理の店先の前（広場）
  plazaEast: { x: 1900, y: 1200 }, // 広場の東（店の区画の右下の角の前）
  rightRoad: { x: 2090, y: 1000 }, // 店の区画と右の家並みの間の道
  shopsEast: { x: 2300, y: 617 }, // 商店の通りの東（雑貨屋の前）
  shopsCorner: { x: 2580, y: 615 }, // 商店の通りの東の端（裏道へ上がる角）
  cornerEast: { x: 2700, y: 540 }, // 工事中の柵の手前の広い所
  alleyEast: { x: 2612, y: 190 }, // 裏道の東の端（曲がり角の内側。縁石の外は花壇。この先の曲がり道は工事中の柵の上で行き止まり）
  alleyWest: { x: 1200, y: 157 }, // 裏道の西の端
  westLane: { x: 1090, y: 420 }, // 西の下り道（商店の通りと裏道の西の端をつなぐ。裏道の入口）
  shopsMid: { x: 1500, y: 610 }, // 商店の通りの中ほど
  shopsWest: { x: 760, y: 600 }, // 商店の通りの西（カフェの前）
  leftRoad: { x: 450, y: 800 }, // 左の大通り
  bench: { x: 730, y: 1040 }, // 作業台の前（修理店の左の作業場）
  festival: { x: 1610, y: 1960 }, // 屋台の間（広場から祭りの通りへ下りる所）
  festivalRoad: { x: 1300, y: 2045 } // 祭りの通り（屋台の前）
} as const satisfies Record<string, Point>;

// 店先から出て一周し、店先へ戻る道順（裏道は通らない）
export const CLOCKWISE: readonly Point[] = [
  LOOP.shopFront, LOOP.plazaEast, LOOP.rightRoad, LOOP.shopsEast, LOOP.shopsMid, LOOP.shopsWest, LOOP.leftRoad, LOOP.bench, LOOP.shopFront
];
// 店先から裏道の西の端まで（部品を拾いに行く道）：作業場の前 → 左の大通り → 商店の通りの西 → 西の下り道 → 裏道
export const TO_ALLEY: readonly Point[] = [LOOP.bench, LOOP.leftRoad, LOOP.shopsWest, LOOP.westLane, LOOP.alleyWest];
// 裏道の西の端から作業場まで（部品を持って戻る道）
export const ALLEY_TO_BENCH: readonly Point[] = [LOOP.alleyWest, LOOP.westLane, LOOP.shopsWest, LOOP.leftRoad, LOOP.bench];

const run = (s: Session, sec: number, dt = 1 / 60) => { for (let t = 0; t < sec; t += dt) s.tick(dt); };

// 1地点ずつ、タップした場所まで歩く（着くまで最大 sec 秒）。着けなかった地点を返す（全部着けたら null）
export function walkVia(s: Session, points: readonly Point[], sec = 20): Point | null {
  for (const p of points) {
    s.goTo(p);
    for (let t = 0; t < sec && s.sim.target; t += 0.25) run(s, 0.25);
    run(s, 0.3);
    if (Math.hypot(s.sim.pos.x - p.x, s.sim.pos.y - p.y) > 20) return p;
  }
  return null;
}
