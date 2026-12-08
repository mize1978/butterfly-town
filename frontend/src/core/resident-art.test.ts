import { describe, expect, it } from "vitest";
import { WALK_HEIGHT } from "./appearance";
import { RESIDENT_ART_FILES, residentArt, residentHeight } from "./resident-art";

// 住民3人（residents.yml の key a・b・c）は、それぞれ別の立ち絵を使う。
// 絵はみぜが ChatGPT で作った「バタフライタウンの村人三人組」を1人ずつに分けたもの（制作時の会話で「画像の左から A・B・C」）
describe("住民ごとの立ち絵", () => {
  it("a・b・c はそれぞれ別のファイルを使う", () => {
    const files = ["a", "b", "c"].map((k) => residentArt(k).file);
    expect(new Set(files).size).toBe(3);
    expect(files).toEqual(["resident-a", "resident-b", "resident-c"]);
    expect(RESIDENT_ART_FILES).toEqual(files);
  });

  it("足元は絵の中にあり、背丈は絵の高さを超えない", () => {
    for (const k of ["a", "b", "c"]) {
      const a = residentArt(k), [w, h] = a.canvasSize;
      expect(a.footX, k).toBeGreaterThan(0); expect(a.footX, k).toBeLessThan(w);
      expect(a.footY, k).toBeLessThanOrEqual(h);
      expect(a.figureH, k).toBeLessThanOrEqual(a.footY);
    }
  });

  it("3人とも同じ倍率で描き、元の絵の背丈の違いを残す（A が主人公と同じ高さ・B・C は少し低い）", () => {
    expect(residentHeight("a")).toBeCloseTo(WALK_HEIGHT, 0);
    expect(residentHeight("b")).toBeLessThan(residentHeight("a"));
    expect(residentHeight("c")).toBeLessThan(residentHeight("b"));
  });

  it("知らない key は住民a の絵で描く（絵が無くて消えないように）", () => {
    expect(residentArt("z").file).toBe("resident-a");
  });
});
