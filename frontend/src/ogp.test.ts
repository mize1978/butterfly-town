// リンクを共有したときの表示（OGP）。index.html の og タグと、共有用の画像（public/ogp.jpg・1200×630）を確かめる
import { describe, expect, it } from "vitest";

// node の型を入れずに読む（art-in-repo.test.ts と同じ形）
type Fs = { readFileSync(path: URL, encoding?: "utf8"): string & Uint8Array };
const fs = (globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }).process.getBuiltinModule("node:fs") as Fs;
const html = fs.readFileSync(new URL("../index.html", import.meta.url), "utf8");
const meta = (attr: "property" | "name", key: string) => html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)">`))?.[1];

// JPEG の大きさ（SOF0〜SOF2 の幅・高さ）を読む
function jpegSize(buf: Uint8Array): { width: number; height: number } {
  const u16 = (at: number) => (buf[at] << 8) | buf[at + 1];
  let i = 2;
  while (i < buf.length) {
    const marker = buf[i + 1], len = u16(i + 2);
    if (marker >= 0xc0 && marker <= 0xc2) return { height: u16(i + 5), width: u16(i + 7) };
    i += 2 + len;
  }
  throw new Error("JPEG の大きさを読めない");
}

describe("リンクを共有したときの表示（OGP）", () => {
  it("タイトル・説明・URL・画像・大きな画像のカードを書く。URL は公開版の絶対 URL", () => {
    expect(meta("property", "og:title")).toContain("Butterfly Town");
    expect(meta("property", "og:description")?.length).toBeGreaterThan(20);
    expect(meta("name", "description")).toBe(meta("property", "og:description"));
    expect(meta("property", "og:type")).toBe("website");
    expect(meta("property", "og:url")).toBe("https://butterfly-town.onrender.com/");
    expect(meta("property", "og:image")).toBe("https://butterfly-town.onrender.com/ogp.jpg");
    expect(meta("name", "twitter:card")).toBe("summary_large_image");
    expect(meta("property", "og:image:alt")).toBeTruthy();
  });

  it("画像は public/ogp.jpg にあり、og タグと同じ 1200×630。1MB 未満", () => {
    const buf = fs.readFileSync(new URL("../public/ogp.jpg", import.meta.url));
    expect(jpegSize(buf)).toEqual({ width: 1200, height: 630 });
    expect([meta("property", "og:image:width"), meta("property", "og:image:height")]).toEqual(["1200", "630"]);
    expect(buf.length).toBeLessThan(1024 * 1024);
  });
});
