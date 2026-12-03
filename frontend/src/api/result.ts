// 終わった街の振り返り（#34）。GET /api/v1/playthrough/result
// 同じ Cookie のゲストが最後に終えた街の勝敗・進み具合・出来事。無ければ null（404 no_result）
import { PlaythroughError } from "./playthrough";
import { parseEvent, type TimeSlotEvent } from "./time-slot";

export type ResultEvent = TimeSlotEvent & { timeIndex: number };
export type FestivalResult = {
  result: "success" | "failure";
  festivalProgress: number;
  successProgress: number; // 成功ライン（Rails の Playthrough::SUCCESS_PROGRESS）
  timeSlots: number;
  interventionsUsed: number;
  events: ResultEvent[]; // 時間帯の順
};

const URL = "/api/v1/playthrough/result";
const isInt = (v: unknown): v is number => typeof v === "number" && Number.isInteger(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

export function parseResult(body: unknown): FestivalResult {
  if (!isObj(body)) throw new PlaythroughError("振り返りが JSON のオブジェクトではありません");
  const { result, festival_progress, success_progress, time_slots, interventions_used, events } = body;
  if (result !== "success" && result !== "failure") throw new PlaythroughError("振り返りの勝敗が正しくありません");
  if (![festival_progress, success_progress, time_slots, interventions_used].every(isInt)) throw new PlaythroughError("振り返りの数が正しくありません");
  if (!Array.isArray(events)) throw new PlaythroughError("振り返りの出来事が正しくありません");
  return {
    result, festivalProgress: festival_progress as number, successProgress: success_progress as number,
    timeSlots: time_slots as number, interventionsUsed: interventions_used as number,
    events: events.map((e) => {
      if (!isObj(e) || !isInt(e.time_index)) throw new PlaythroughError("振り返りの出来事に時間帯がありません");
      return { ...parseEvent(e), timeIndex: e.time_index };
    })
  };
}

export async function fetchResult(): Promise<FestivalResult | null> {
  let res: Response;
  try {
    res = await fetch(URL, { credentials: "same-origin", headers: { Accept: "application/json" } });
  } catch {
    throw new PlaythroughError("サーバーに接続できませんでした");
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new PlaythroughError(`振り返りを取得できませんでした（HTTP ${res.status}）`);
  let body: unknown;
  try { body = await res.json(); } catch { throw new PlaythroughError("振り返りが JSON ではありません"); }
  return parseResult(body);
}
