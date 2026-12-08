// 全体図（地図）に出す場所。迷ったときに街全体で位置を確かめるための印で、部品の場所は探す楽しみとして出さない。
// 位置は街の座標（街全体の絵「蝶の町、工事中の新道」の画素）
import type { Point, Town } from "../core/world";
import { BENCH, SHOP } from "./errand";

export type Landmark = { name: string; at: Point };

export const LANDMARKS: readonly Landmark[] = [
  { name: "スクーター修理", at: SHOP.pos },
  { name: "作業台", at: BENCH.pos },
  { name: "商店（パン屋・花屋・雑貨屋）", at: { x: 1950, y: 470 } }, // 3軒の真ん中（花屋）
  { name: "祭りの通り", at: { x: 1450, y: 2045 } }, // 屋台の前の通り
  { name: "工事中の出口", at: { x: 2800, y: 330 } } // 工事中の柵（この先はまだ通れない）
];

// 街の座標を、全体図の上の位置（左上からの割合 %）に変える
export function mapPoint(town: Town, p: Point): { left: number; top: number } {
  return { left: (p.x / town.size.width) * 100, top: (p.y / town.size.height) * 100 };
}
