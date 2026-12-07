// 遊び方（S25）の説明が、いまの実装と合っていること。
// 住民の判断と会話の返事は決まった応答（AI未接続）・時間帯は「時間帯を進める」で進む・住民との会話は1時間帯に1回
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HowToBody } from "./HowToScreen";

const text = renderToStaticMarkup(createElement(HowToBody)).replace(/<[^>]+>/g, " ");

describe("遊び方の説明", () => {
  it("住民の判断と会話の返事が決まった応答（AI未接続）であることを書く", () => {
    expect(text).toContain("決まった応答");
    expect(text).toContain("AIは未接続");
  });

  it("時間帯の進め方と、15の時間帯の後に結果を見られることを書く", () => {
    expect(text).toContain("「時間帯を進める」");
    expect(text).toContain("「結果を見る」");
  });

  it("住民との会話は1時間帯に1回で、時間帯を進めるとまた話せることを書く", () => {
    expect(text).toContain("1時間帯に1回");
    expect(text).toContain("時間帯を進めると、また話せます");
  });

  it("古い説明（サンプル会話・時間帯を進める操作はまだない）を残さない", () => {
    expect(text).not.toContain("サンプル会話");
    expect(text).not.toContain("時間帯を進める操作はまだありません");
  });
});
