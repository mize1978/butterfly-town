// 遊び方（S25）の説明が、いまの実装と合っていること。
// 住民の判断と会話の返事は決まった応答（AI未接続）・時間帯は「時間帯を進める」で進む・住民との会話は1時間帯に1回
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { HowToBody } from "./HowToScreen";

const text = renderToStaticMarkup(createElement(HowToBody, { aiDecisions: false })).replace(/<[^>]+>/g, " ");

describe("遊び方の説明：住民の行動判断がAIのとき（#30）", () => {
  const ai = renderToStaticMarkup(createElement(HowToBody, { aiDecisions: true })).replace(/<[^>]+>/g, " ");

  it("住民の行動判断はAI、プレイヤーとの会話の返事は決まった文だと分けて書く", () => {
    expect(ai).toContain("住民の行動の判断はAI（実LLM）が行い");
    expect(ai).toContain("プレイヤーとの会話の返事は決まった文です（AIではありません）");
    expect(ai).not.toContain("AIは未接続");
  });

  it("会話の返事もAIのとき（#32）は、両方をAIが行うと書き、「決まった文」とは書かない", () => {
    const both = renderToStaticMarkup(createElement(HowToBody, { aiDecisions: true, aiConversation: true })).replace(/<[^>]+>/g, " ");
    expect(both).toContain("住民の行動の判断と、プレイヤーとの会話の返事の両方をAI（実LLM）が行います");
    expect(both).not.toContain("決まった文です");
    expect(both).not.toContain("AIは未接続");
  });

  it("方式がまだ分からないときは、どちらとも書かない", () => {
    const unknown = renderToStaticMarkup(createElement(HowToBody, { aiDecisions: undefined })).replace(/<[^>]+>/g, " ");
    expect(unknown).not.toContain("AIは未接続");
    expect(unknown).not.toContain("AI（実LLM）が行い");
  });
});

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
