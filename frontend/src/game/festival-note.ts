// 祭りの準備の手ごたえ：時間帯を進めた後に「誰の行動でいくつ進んだか」を書く。
// 準備が増えるのは、住民の「準備をする」（worked）が成立したときだけで、1人1回につき +1（Rails の TimeSlotProcessor）。
// 会話・修理・誘い・相談・承諾では増えない。画面では数を作らず、Rails が確定した出来事を数えるだけ
import type { TimeSlotEvent } from "../api/time-slot";
import { residentName } from "./residents";

export const FESTIVAL_GUIDE = "祭りの準備は、住民が準備をすると進みます。「介入」は、住民が動くきっかけになります。";

export function festivalNote(events: readonly TimeSlotEvent[]): { gained: number; text: string; short: string } {
  const by = events.filter((e) => e.kind === "worked").map((e) => (e.actorKey ? residentName(e.actorKey) : "だれか"));
  const short = `+${by.length}（${by.join("・")}）`; // 目標の札のとなりに置く短い形
  return by.length ? { gained: by.length, text: `祭りの準備 ${short}`, short } : { gained: 0, text: "準備は変わらず", short: "" };
}
