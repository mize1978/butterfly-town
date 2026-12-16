import { describe, expect, it } from "vitest";
import { inside } from "../core/world";
import { ART_SIZE, EDGE_FEATHER, EDGE_INSET, FLOW_DIR, RIVER, canvasSize, WATER } from "./river";

// node の型を入れずに読む（art-in-repo.test.ts と同じ形）
type Fs = { readFileSync(path: URL): Uint8Array };
const fs = (globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }).process.getBuiltinModule("node:fs") as Fs;

// PNG の幅・高さ（IHDR）を読む
function pngSize(buf: Uint8Array) {
  const u32 = (at: number) => ((buf[at] << 24) | (buf[at + 1] << 16) | (buf[at + 2] << 8) | buf[at + 3]) >>> 0;
  return { width: u32(16), height: u32(20) };
}

// 絵（いまの town.png・3000×2098）を見て確かめた地点
const WATER_POINTS = [[700, 1320], [950, 1450], [1100, 1600], [1300, 1660]] as const;
const DRY_POINTS = {
  橋の壁: [1000, 1300], 橋の右の付け根: [1200, 1450], 右下の植え込み: [1430, 1640], 左の柵の植え込み: [700, 1480],
  手前の植え込み: [900, 1680], 石畳: [1500, 1300], 前の範囲が乗っていた左の石畳: [300, 1250], 左の建物: [60, 1400]
} as const;

describe("タイトルの川の範囲", () => {
  it("座標の基準は、いまの背景の絵（town.png）と同じ大きさ", () => {
    const png = pngSize(fs.readFileSync(new URL("../../public/art/town.png", import.meta.url)));
    expect(ART_SIZE).toEqual(png);
  });

  it("重ねるキャンバスは、絵と同じ縦横比（背景の cover と同じに伸び縮みして、ずれない）", () => {
    for (const q of Object.values(WATER)) {
      const { width, height } = canvasSize(q.scale);
      expect(Math.abs(width / height - ART_SIZE.width / ART_SIZE.height)).toBeLessThan(0.002);
    }
  });

  it("絵の中に収まっている", () => {
    for (const [x, y] of RIVER) {
      expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(ART_SIZE.width);
      expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(ART_SIZE.height);
    }
  });

  it("水面の地点は含み、橋・岸・植え込み・石畳・建物は含まない（動くのは川だけ）", () => {
    for (const [x, y] of WATER_POINTS) expect(inside(x, y, RIVER), `水面 ${x},${y}`).toBe(true);
    for (const [name, [x, y]] of Object.entries(DRY_POINTS)) expect(inside(x, y, RIVER), name).toBe(false);
  });

  it("縁のぼかしは川の範囲の内側で終わる（範囲を先に内へ縮めてからぼかすので、岸・植え込みに滲まない）", () => {
    // ぼかし（ガウス）の裾は σ の 2.5 倍でほぼ 0（0.6%）。縮める幅がそれ以上あれば、範囲の外の画素は変わらない
    expect(EDGE_INSET).toBeGreaterThanOrEqual(2.5 * EDGE_FEATHER);
  });

  it("流れの向きは長さ1で、水路に沿って左上の奥から右下の手前へ向かう", () => {
    expect(Math.hypot(FLOW_DIR.x, FLOW_DIR.y)).toBeCloseTo(1, 6);
    expect(FLOW_DIR.y).toBeGreaterThan(0);
  });
});
