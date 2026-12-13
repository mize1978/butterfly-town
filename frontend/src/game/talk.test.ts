import { describe, expect, it } from "vitest";
import { answerLines, replyLines, TALK_TOPICS, talkNote, talkTopics, talkUnavailable } from "./talk";

describe("住民との会話（#32）：話題と返事", () => {
  it("話題の候補は「祭りの準備のこと」「ほかの住民のこと」", () => {
    expect(TALK_TOPICS).toEqual([{ key: "festival", label: "祭りの準備のこと" }, { key: "others", label: "ほかの住民のこと" }]);
  });

  it("返事の行は住民の発言だけを出す（プレイヤーの話題は選んだボタンなので出さない）", () => {
    expect(replyLines({ resident: "a", topic: "others", timeIndex: 0, lines: [{ speaker: "player", text: "ほかの住民のこと" }, { speaker: "a", text: "返事" }] }))
      .toEqual([{ speaker: "resident", text: "返事" }]);
  });

  it("この時間帯にもう話したときは、理由（時間帯を進めるとまた話せる）を出す。話せるときは null", () => {
    expect(talkUnavailable({ talkAvailable: false })).toBe("この時間帯はもう話しました。時間帯を進めると、また話せます。");
    expect(talkUnavailable({ talkAvailable: true })).toBeNull();
  });

  it.each([
    ["already_talked", "この時間帯はもう話しました。時間帯を進めると、また話せます。"],
    ["not_here", "その住民は、いま街にいません。"],
    ["running", "時間帯を進めている途中です。進め終わってから話しかけてください。"],
    ["stale", "話している間に街の様子が変わったので、返事を取り消しました。もう一度話しかけられます。"],
    ["finished", "この街の時間帯は、もう終わっています。"],
    ["reply_failed", "返事を作れませんでした。この時間帯の会話は使っていないので、もう一度話しかけられます。"],
    ["budget", "AI の予算が足りないため、今月は返事を作れません。この時間帯の会話は使っていません。"]
  ])("断られた理由 %s の案内", (error, text) => {
    expect(talkNote(error)).toBe(text);
  });

  // 「部品のこと」（#64 のヒント）も同じ会話枠に数える（PR #76 のレビュー P2）
  it("話題の並び：修理の依頼中だけ「部品のこと」を足す。会話枠を使ったら、部品のことも押せない", () => {
    expect(talkTopics({ talkAvailable: true }, false).map((t) => t.key)).toEqual(["festival", "others"]);
    expect(talkTopics({ talkAvailable: true }, true)).toEqual([
      { key: "festival", label: "祭りの準備のこと", disabled: null },
      { key: "others", label: "ほかの住民のこと", disabled: null },
      { key: "parts", label: "部品のこと", disabled: null }
    ]);
    const why = "この時間帯はもう話しました。時間帯を進めると、また話せます。";
    expect(talkTopics({ talkAvailable: false }, true).map((t) => t.disabled)).toEqual([why, why, why]);
  });

  const HINT = [{ speaker: "resident" as const, text: "固定のヒント" }];
  const answered = (topic: string, lines: { speaker: string; text: string }[]) =>
    ({ ok: true, error: null, state: null, conversation: { resident: "a", topic, timeIndex: 0, lines } });

  it("Rails が受け付けたら、部品のことは画面の固定のヒントを、ほかの話題は住民の返事を出す", () => {
    expect(answerLines(answered("parts", [{ speaker: "player", text: "部品のこと" }]), HINT)).toEqual(HINT);
    expect(answerLines(answered("others", [{ speaker: "player", text: "ほかの住民のこと" }, { speaker: "a", text: "返事" }])))
      .toEqual([{ speaker: "resident", text: "返事" }]);
  });

  it("断られたら、部品のことでもヒントを出さず理由を出す", () => {
    expect(answerLines({ ok: false, error: "already_talked", state: null, conversation: null }, HINT))
      .toEqual([{ speaker: "note", text: "この時間帯はもう話しました。時間帯を進めると、また話せます。" }]);
  });
});
