// 祭りの勝敗・振り返り（#34）の文。勝敗と進み具合は Rails が決めた値のまま出す。
// 出来事の文は時間帯の結果と同じ describeEvent を使う（うわさの中身・相手がもう知っていたかは出さない・#33）
import type { FestivalResult, ResultEvent } from "../api/result";
import { residentName } from "./residents";
import { describeEvent, slotLabel } from "./time-slot";

export function verdict(r: FestivalResult): { success: boolean; title: string; detail: string } {
  const success = r.result === "success";
  return { success, title: success ? "祭りは成功！" : "祭りは失敗…", detail: `祭りの準備 ${r.festivalProgress}（成功ライン ${r.successProgress}）` };
}

const INTERVENTIONS = new Set(["rumored", "gathering_announced", "gathering_held"]);
const at = (e: ResultEvent) => `${slotLabel(e.timeIndex)}：${describeEvent(e)}`;

// プレイヤーの介入（蝶を放った）と、その結果の集まり
export const interventionLines = (r: FestivalResult): string[] => r.events.filter((e) => INTERVENTIONS.has(e.kind)).map(at);

// 出来事のあった時間帯ごとの文（時間帯の順）
export function timeline(r: FestivalResult): { label: string; lines: string[] }[] {
  const slots = new Map<number, string[]>();
  for (const e of [...r.events].sort((a, b) => a.timeIndex - b.timeIndex)) {
    slots.set(e.timeIndex, [...(slots.get(e.timeIndex) ?? []), describeEvent(e)]);
  }
  return [...slots.entries()].map(([i, lines]) => ({ label: slotLabel(i), lines }));
}

// 関係の変化：住民どうしのやり取り（誘う・返事・相談・伝える）を、住民の組ごとに時間帯の順でまとめる。
// 好感度の数値は持っていない（relationships は未使用）ので、出来事そのものを並べる
const BETWEEN = new Set(["invited", "accepted", "declined", "consulted", "told"]);
export function relationshipChanges(r: FestivalResult): { pair: string; lines: string[] }[] {
  const pairs = new Map<string, string[]>();
  for (const e of r.events) {
    if (!BETWEEN.has(e.kind) || !e.targetKey || e.actorKey === "player") continue;
    const key = [e.actorKey, e.targetKey].sort().join("・"); // 組は key で数える（名前は書くときだけ）
    pairs.set(key, [...(pairs.get(key) ?? []), at(e)]);
  }
  return [...pairs.entries()].sort(([a], [b]) => a.localeCompare(b))
    .map(([pair, lines]) => ({ pair: pair.split("・").map(residentName).join("・"), lines }));
}
