// カメラ（画面に映す街の範囲）。人物を少し遅れて追い、街の外は映さない（上の余白だけは映す）。
// 映す大きさは PC では 1375×825。もとは 1100×660（徒歩・スクーター接続の試作で比較した「4195と同じ範囲」）だったが、
// 街が 3000×2098 になって（12/08）寄りすぎて見えたため、2026-12-11 に 1.25 倍（倍率 80%）へ広げた。スマホは画面の形に合わせた大きさを渡す。
// 街がこれより小さければ街全体を映す
import type { Point, Town } from "./world";

export type View = { x: number; y: number; w: number; h: number };
export type ViewSize = { w: number; h: number };
// 映す範囲を広げた倍率。名札・看板の文字は、これを掛けて画面の上の大きさを保つ（view-size.ts の tagStyle）
export const VIEW_WIDEN = 1.25;
export const VIEW_SIZE: ViewSize = { w: 1100 * VIEW_WIDEN, h: 660 * VIEW_WIDEN };
const LOOK_UP = 90; // 足元より少し上（体の中ほど）を画面の中央に置く

// 上だけは、地図の余白（margin.top）の分まで街の絵の外を映せる（絵のいちばん上の道に立っても頭まで映すため）
export function viewTarget(town: Town, focus: Point, size: ViewSize = VIEW_SIZE): View {
  const top = town.margin?.top ?? 0;
  const w = Math.min(size.w, town.size.width), h = Math.min(size.h, town.size.height + top);
  return {
    x: Math.min(town.size.width - w, Math.max(0, focus.x - w / 2)),
    y: Math.min(town.size.height - h, Math.max(top > 0 ? -top : 0, focus.y - LOOK_UP - h / 2)),
    w, h
  };
}

// 1フレーム分だけ近づける（急に跳ばないように少し遅れて追う）
export function follow(town: Town, v: View, focus: Point, dt: number, size: ViewSize = VIEW_SIZE): View {
  const t = viewTarget(town, focus, size), k = 1 - Math.exp(-8 * Math.max(0, dt));
  return { x: v.x + (t.x - v.x) * k, y: v.y + (t.y - v.y) * k, w: t.w, h: t.h };
}
