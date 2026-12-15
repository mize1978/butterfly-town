import { describe, expect, it } from "vitest";
import { TOWN } from "../test/town";
import { allowed, inside, moveAlong, WALK_RADIUS, type Poly } from "./world";

// 多角形の内外の判定（外枠で先に弾く前と同じ式）。inside() の結果がこれと1点も変わらないことを確かめる（#111）
function insideRef(x: number, y: number, poly: Poly): boolean {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

describe("通行判定", () => {
  it("多角形の内外の判定は、外枠で先に弾いても結果が変わらない（街の全ての多角形・頂点と外枠の縁を含む）", () => {
    const polys = [TOWN.walkable, ...(TOWN.paths ?? []), ...TOWN.foreground];
    let checked = 0;
    for (const poly of polys) {
      const xs = poly.map(([x]) => x), ys = poly.map(([, y]) => y);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const pts: [number, number][] = [];
      for (let y = y0 - 8; y <= y1 + 8; y += 8) for (let x = x0 - 8; x <= x1 + 8; x += 8) pts.push([x, y]);
      for (const [vx, vy] of poly) for (const d of [-1, -0.5, 0, 0.5, 1]) pts.push([vx + d, vy], [vx, vy + d]); // 頂点のまわり
      for (let t = 0; t <= 1; t += 0.125) { const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t; pts.push([x0, y], [x1, y], [x, y0], [x, y1]); } // 外枠の縁の上
      for (const [x, y] of pts) { expect(inside(x, y, poly), `${x},${y}`).toBe(insideRef(x, y, poly)); checked++; }
    }
    expect(checked).toBeGreaterThan(10000);
  });

  it("出現位置には立てる。歩ける範囲の外（建物・水路）には立てない", () => {
    expect(allowed(TOWN, TOWN.spawn.x, TOWN.spawn.y)).toBe(true);
    expect(allowed(TOWN, 100, 100)).toBe(false);
    expect(allowed(TOWN, 1500, 1000)).toBe(false);
  });

  it("中心が範囲内でも、足元の円がはみ出す位置には立てない", () => {
    const x = 840 - 2, y = 1000 + 4; // 広場の左上の角（作業台の右下）の頂点のすぐ内側
    expect(inside(x, y, TOWN.walkable)).toBe(true);
    expect(allowed(TOWN, x, y, WALK_RADIUS)).toBe(false);
  });

  it("壁に向かって大きく進んでも、境界の手前で止まり、範囲を飛び越えない", () => {
    const r = moveAlong(TOWN, TOWN.spawn, 0, -1, 2000);
    expect(r.blocked).toBe(true);
    expect(allowed(TOWN, r.x, r.y)).toBe(true);
    expect(r.moved).toBeLessThan(2000);
  });
});
