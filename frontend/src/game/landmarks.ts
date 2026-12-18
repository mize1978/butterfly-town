// 全体図（地図）に出す場所。迷ったときに街全体で位置を確かめるための印で、部品の場所は探す楽しみとして出さない。
// 位置は街の座標（街全体の絵「蝶の町、工事中の新道」の画素）
import type { Point, Town } from "../core/world";
import { BENCH, PART_IDS, SHOP, type Repair } from "./errand";

export type Landmark = { name: string; at: Point };

export const LANDMARKS: readonly Landmark[] = [
  { name: "スクーター修理", at: SHOP.pos },
  { name: "作業台", at: BENCH.pos },
  { name: "商店（パン屋・花屋・雑貨屋）", at: { x: 1950, y: 470 } }, // 3軒の真ん中（花屋）
  { name: "上の道へ上がる坂道", at: { x: 1090, y: 420 } }, // 商店の左から上の道へ上がる坂道（上の道へはここからだけ入れる）
  { name: "祭りの通り", at: { x: 1450, y: 2045 } }, // 屋台の前の通り
  { name: "工事中の出口", at: { x: 2800, y: 330 } } // 工事中の柵（この先はまだ通れない）
];

// 街の座標を、全体図の上の位置（左上からの割合 %）に変える
export function mapPoint(town: Town, p: Point): { left: number; top: number } {
  return { left: (p.x / town.size.width) * 100, top: (p.y / town.size.height) * 100 };
}

// 依頼の進み具合から決める「次の行き先」。開始直後に修理屋の場所が分かるよう、案内文と全体図の印（次はここ）に使う。
// 部品そのものの場所は出さない（探す楽しみ）。部品を集める間は、部品がある上の道へ上がる坂道を指す
// （上の道へは商店の左の坂道からだけ入れる。工事中の柵の左は通れない）
export function nextStop(r: Repair): Landmark | null {
  const name = !r.accepted ? "スクーター修理" : r.done ? null : r.collected.length === PART_IDS.length ? "作業台" : ALLEY_ENTRANCE;
  return name ? LANDMARKS.find((l) => l.name === name) ?? null : null;
}

// from から見た to の方向（画面の向き。上＝奥）。8方向
const WORDS = ["右", "右下", "下", "左下", "左", "左上", "上", "右上"] as const;
export function directionWord(from: Point, to: Point): string {
  const i = Math.round(Math.atan2(to.y - from.y, to.x - from.x) / (Math.PI / 4));
  return WORDS[(i + 8) % 8];
}

// 案内文（何も選んでいない・近くに話せる相手がいないときに出す）。次の行き先の話せる距離（150）に入ったら出さない。
// 400 以内なら「すぐそばの」、それより遠ければ「いまいる場所の」と方向を添える
const REACH = 150, CLOSE = 400;
const ALLEY_ENTRANCE = "上の道へ上がる坂道";
const IN_ALLEY_Y = 230; // 上の道（商店の並びの上・y 130〜180）とその曲がり角にいるとき
export function stopHint(here: Point, r: Repair): string | null {
  const stop = nextStop(r);
  if (!stop) return null;
  if (stop.name === ALLEY_ENTRANCE && here.y < IN_ALLEY_Y) return null; // 上の道に入った後は、入口へ戻る案内を出さない（部品は上の道にある）
  const d = Math.hypot(stop.at.x - here.x, stop.at.y - here.y);
  if (d <= REACH) return null;
  return `次は${stop.name}：${d <= CLOSE ? "すぐそばの" : "いまいる場所の"}${directionWord(here, stop.at)}です。「地図」で場所を確かめられます。`;
}
