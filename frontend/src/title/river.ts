// タイトルの川の演出に使う値。座標はすべて街の絵（public/art/town.png・3000×2098）の上の位置。
// 水面の範囲は絵を見て手でなぞったもの。橋・石の岸・植え込み・水にかかる葉にかからないよう、水面の内側を通している
// （2026-12-16：絵を 1536×1024 から差し替えた後も古い座標のままで、石畳・植え込みが揺れていたのを直した。river.test.ts が絵の大きさと照らし合わせる）
import type { Poly } from "../core/world";

export const ART_SIZE = { width: 3000, height: 2098 } as const;

// 橋の下から手前（下）へ流れる水路の水面。時計回り
export const RIVER: Poly = [
  [618, 1256], [690, 1286], [760, 1286], [806, 1296], [830, 1344], [896, 1360], [958, 1392], [1010, 1388], [1070, 1376], [1096, 1394],
  [1108, 1420], [1124, 1452], [1144, 1494], [1205, 1532], [1250, 1576], [1290, 1600], [1328, 1616], [1364, 1650], [1380, 1688], [1200, 1702],
  [1000, 1694], [976, 1684], [960, 1652], [910, 1612], [868, 1588], [846, 1548], [824, 1508], [802, 1472], [774, 1444], [752, 1418],
  [708, 1390], [668, 1362], [638, 1334], [618, 1300]
];

// 水が流れる向き（絵の上で、左上の奥（橋の左のアーチの下）から右下の手前へ。水路の向きに合わせる）。長さ1
const FLOW = { x: 0.87, y: 0.49 };
export const FLOW_DIR = { x: FLOW.x / Math.hypot(FLOW.x, FLOW.y), y: FLOW.y / Math.hypot(FLOW.x, FLOW.y) };

// 動きの強さ。full＝PC、lite＝スマホなど（解像度・揺れ・光を控えめにし、30コマ/秒に抑える）
export type WaterQuality = "full" | "lite";
export const WATER = {
  full: { scale: 1, ripple: 3, glint: 1, fps: 60 },
  lite: { scale: 0.5, ripple: 2.2, glint: 0.75, fps: 30 }
} as const satisfies Record<WaterQuality, { scale: number; ripple: number; glint: number; fps: number }>;
export const EDGE_FEATHER = 8; // 水面の縁をぼかす幅（ぼかしの σ・絵の座標）。縁で揺れが急に途切れないようにする
// ぼかす前に、川の範囲をこの幅だけ内へ縮める（絵の座標）。ぼかしの裾が範囲の外の岸・植え込みに滲まないようにする
export const EDGE_INSET = 3.5 * EDGE_FEATHER; // ぼかしの裾（σ の 2.5 倍）＋拡大・縮小で滲む分の余裕

// 波の模様の大きさの基準（揺れ・光の筋の細かさは、この幅の上の px で決める。絵を差し替えても見た目の細かさを変えない）
export const PATTERN_WIDTH = 1536;
// 重ねるキャンバスの大きさ。縦横比は絵と同じにする（CSS の cover で背景と同じに伸び縮みさせるため）
export function canvasSize(scale: number) {
  const width = Math.round(PATTERN_WIDTH * scale);
  return { width, height: Math.round(width * ART_SIZE.height / ART_SIZE.width) };
}
