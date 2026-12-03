import { describe, expect, it } from "vitest";
import { replyLines, TALK_TOPICS, talkNote, talkUnavailable } from "./talk";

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
    ["finished", "この街の時間帯は、もう終わっています。"]
  ])("断られた理由 %s の案内", (error, text) => {
    expect(talkNote(error)).toBe(text);
  });
});
