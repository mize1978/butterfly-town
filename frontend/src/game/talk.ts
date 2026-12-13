// 住民との会話（#32）の画面の決まり。話題は決まった候補から選び、返事は Rails の作り手（決まった返事か実LLM）が作る。
// 会話は話を聞くだけ（記憶・行動は変えない）。1時間帯に会話1回で、時間帯を進めるとまた話せる
import type { Conversation, ConversationResult, TalkTopic } from "../api/conversation";
import type { PlaythroughState } from "../api/playthrough";
import type { SampleLine } from "./sample-resident";

export const TALK_TOPICS: readonly { key: TalkTopic; label: string }[] = [
  { key: "festival", label: "祭りの準備のこと" },
  { key: "others", label: "ほかの住民のこと" }
];

const ALREADY = "この時間帯はもう話しました。時間帯を進めると、また話せます。";

// 返事の行：住民の発言だけ（プレイヤーの話題は押したボタンなので、文としては出さない）
export const replyLines = (c: Conversation): SampleLine[] =>
  c.lines.filter((l) => l.speaker !== "player").map((l) => ({ speaker: "resident", text: l.text }));

// この時間帯に話せないときの理由（話題のボタンを押せなくする）。話せるなら null
export const talkUnavailable = (s: Pick<PlaythroughState, "talkAvailable">): string | null => (s.talkAvailable === false ? ALREADY : null);

// 断られた・反映しなかったときの案内
export function talkNote(error: string | null): string {
  switch (error) {
    case "already_talked": return ALREADY;
    case "not_here": return "その住民は、いま街にいません。";
    case "running": return "時間帯を進めている途中です。進め終わってから話しかけてください。";
    case "pending": return "前の会話の返事を待っています。少し待ってから話しかけてください。";
    case "stale": return "話している間に街の様子が変わったので、返事を取り消しました。もう一度話しかけられます。";
    case "finished": return "この街の時間帯は、もう終わっています。";
    case "reply_failed": return "返事を作れませんでした。この時間帯の会話は使っていないので、もう一度話しかけられます。";
    case "budget": return "AI の予算が足りないため、今月は返事を作れません。この時間帯の会話は使っていません。";
    default: return "話しかけられませんでした。もう一度お試しください。";
  }
}

// 会話の話題の並び。修理の依頼中（partsAskable）だけ「部品のこと」（#64）を足す。
// 「部品のこと」も同じ会話枠に数えるので、この時間帯にもう話したら、どの話題も押せない
export function talkTopics(s: Pick<PlaythroughState, "talkAvailable">, partsAskable: boolean): { key: TalkTopic; label: string; disabled: string | null }[] {
  const disabled = talkUnavailable(s);
  const topics = partsAskable ? [...TALK_TOPICS, { key: "parts" as const, label: "部品のこと" }] : TALK_TOPICS;
  return topics.map((t) => ({ ...t, disabled }));
}

// 会話の結果から出す文。Rails が受け付けたら、local（部品のことの固定のヒント）があればそれを、なければ住民の返事を出す。
// 断られた・反映しなかったときは理由だけ（ヒントは出さない）
export function answerLines(r: ConversationResult, local?: readonly SampleLine[]): readonly SampleLine[] {
  if (!r.ok || !r.conversation) return [{ speaker: "note", text: talkNote(r.error) }];
  return local ?? replyLines(r.conversation);
}
