// 住民との会話（#32）の API。POST /api/v1/playthrough/conversations
// 返事 201・同じ送信の再送 200（state と会話の行）、断った・反映しなかった 409（error と state）、入力の誤り 422
import { parsePlaythrough, PlaythroughError, type PlaythroughState } from "./playthrough";

export type TalkTopic = "festival" | "others" | "parts"; // parts：修理の部品のこと（返事は画面の固定のヒント）
export type TalkLine = { speaker: string; text: string }; // speaker：player か住民キー
export type Conversation = { resident: string; topic: string; timeIndex: number; lines: TalkLine[] };
export type ConversationResult = { ok: boolean; error: string | null; state: PlaythroughState | null; conversation: Conversation | null };

const URL = "/api/v1/playthrough/conversations";
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function parseConversation(v: unknown): Conversation {
  if (!isObj(v) || typeof v.resident !== "string" || typeof v.topic !== "string" || !Number.isInteger(v.time_index) || !Array.isArray(v.lines)
    || !v.lines.every((l) => isObj(l) && typeof l.speaker === "string" && typeof l.text === "string")) {
    throw new PlaythroughError("会話の形が正しくありません");
  }
  return { resident: v.resident, topic: v.topic, timeIndex: v.time_index as number, lines: (v.lines as TalkLine[]).map((l) => ({ speaker: l.speaker, text: l.text })) };
}

export async function sendConversation(r: { resident: string; topic: TalkTopic; requestId: string }): Promise<ConversationResult> {
  let res: Response;
  try {
    res = await fetch(URL, {
      method: "POST", credentials: "same-origin",
      headers: { Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ resident: r.resident, topic: r.topic, request_id: r.requestId })
    });
  } catch {
    throw new PlaythroughError("サーバーに接続できませんでした");
  }
  if (![200, 201, 409, 422].includes(res.status)) throw new PlaythroughError(`話しかけられませんでした（HTTP ${res.status}）`);
  let body: unknown;
  try { body = await res.json(); } catch { throw new PlaythroughError("会話の結果が JSON ではありません"); }
  if (!isObj(body)) throw new PlaythroughError("会話の結果が JSON のオブジェクトではありません");
  return {
    ok: res.status === 200 || res.status === 201,
    error: typeof body.error === "string" ? body.error : null,
    state: body.state === undefined ? null : parsePlaythrough(body.state),
    conversation: body.conversation === undefined ? null : parseConversation(body.conversation)
  };
}
