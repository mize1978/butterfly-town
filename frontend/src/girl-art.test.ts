// @vitest-environment jsdom
// 主人公の絵は軽くした WebP を読む（初回の読み込みを短くするため）。大きさは登録情報（walk-anchors.json）と同じままで、歩行コマの切り出しがずれない
import { describe, expect, it } from "vitest";
import anchors from "./core/walk-anchors.json";
import { SPRITE_FILES } from "./core/appearance";
import { spriteUrl } from "./game/art";

type Fs = { readFileSync(path: string, encoding?: "utf8"): string & Uint8Array };
const proc = (globalThis as unknown as { process: { cwd(): string; getBuiltinModule(id: string): unknown } }).process;
const fs = proc.getBuiltinModule("node:fs") as Fs;
const manifest = JSON.parse(fs.readFileSync(`${proc.cwd()}/scripts/art-manifest.json`, "utf8")) as Record<string, { bytes: number }>;
const u24 = (b: Uint8Array, i: number) => b[i] + (b[i + 1] << 8) + (b[i + 2] << 16);

describe("主人公の絵（WebP）", () => {
  it.each(SPRITE_FILES)("%s は WebP を読み、透過があり、大きさは登録情報と同じ", (name) => {
    expect(spriteUrl(name)).toBe(`art/${name}.webp`);
    expect(Object.keys(manifest)).toContain(`${name}.webp`);
    expect(Object.keys(manifest)).not.toContain(`${name}.png`);
    const b = fs.readFileSync(`${proc.cwd()}/public/art/${name}.webp`);
    expect(Array.from(b as Uint8Array).slice(8, 16).map((c) => String.fromCharCode(c)).join("")).toBe("WEBPVP8X");
    expect(b[20] & 0x10).toBe(0x10); // 透過あり
    expect([u24(b, 24) + 1, u24(b, 27) + 1]).toEqual((anchors as Record<string, { canvasSize: number[] }>)[name].canvasSize);
  });
  it("9枚の合計は 3MB 未満（PNG では約14MB）", () => {
    const total = SPRITE_FILES.reduce((sum, n) => sum + (manifest[`${n}.webp`]?.bytes ?? Infinity), 0);
    expect(total).toBeLessThan(3 * 1024 * 1024);
  });
});
