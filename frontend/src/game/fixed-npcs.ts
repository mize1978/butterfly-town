// 固定NPC 3人（#107・2026-12-15 みぜ決定）。決まった場所に立ち、決まったセリフで話す。
// AI 住民（Rails の住民・時間帯の判断・祭りの自律行動・記憶・会話の回数）には入れない。時間帯を進めても動かない。
// 立ち絵はみぜが生成した3枚（出どころ・加工は ~/outputs/butterfly-fixed-npcs-01/REPORT.md）。大きさ・足元は resident-art.json の npcs
import type { Point } from "../core/world";
import type { NpcSpotId, Spot } from "./errand";
import type { SampleLine } from "./sample-resident";

export type FixedNpc = { name: string; role: string; art: string; pos: Point }; // pos は足元（街の座標）
// 話しかけられる固定NPC。hit は足元からの体の箱（タップの当たり範囲）
export type TalkingNpc = FixedNpc & { id: NpcSpotId; lines: readonly SampleLine[]; hit: { halfW: number; top: number; bottom: number } };

// 修理屋：スクーター修理の店先・スクーターの左。体は店の当たり範囲（SHOP.hit）の中に収め、押すと今までどおり店の会話・依頼が開く
// （話す言葉は errand.ts の shopReply。ルカの言葉として口調だけ整えた）。店の前の石畳（歩ける）には立たない
export const LUKA: FixedNpc = { name: "ルカ", role: "スクーター修理の整備士", art: "mechanic", pos: { x: 1290, y: 1165 } };

// パン屋の店主：パン屋の店先（売り台の前）。商店の前の通りは一本道なので、通りの上ではなく店先側に立ち、当たり範囲も通りにかけない
export const MINT: TalkingNpc = {
  id: "npc-mint", name: "ミント", role: "パン屋の店主", art: "baker", pos: { x: 1470, y: 596 },
  hit: { halfW: 40, top: 200, bottom: 6 },
  lines: [{ speaker: "resident", text: "いらっしゃい！焼きたてのパンの香りって、元気が出るでしょ？" }]
};

// 広場の常連の子ども：広場の西の端（街灯と柵の手前）。住民の立ち位置（広場の stands）と名札が重ならないよう、北西に離す
export const SORA: TalkingNpc = {
  id: "npc-sora", name: "ソラ", role: "広場の常連", art: "kid", pos: { x: 1530, y: 1430 },
  hit: { halfW: 34, top: 150, bottom: 14 },
  lines: [{ speaker: "resident", text: "商店の上の道には、左の坂道から行けるんだよ" }]
};

export const FIXED_NPCS: readonly FixedNpc[] = [LUKA, MINT, SORA]; // 街に描く3人
export const TALKING_NPCS: readonly TalkingNpc[] = [MINT, SORA]; // 自分の会話を持つ2人（ルカは店の会話）

export const npcSpot = (n: TalkingNpc): Spot => ({
  id: n.id, name: n.name, pos: n.pos, hit: { x: -n.hit.halfW, y: -n.hit.top, w: n.hit.halfW * 2, h: n.hit.top + n.hit.bottom }
});
export const talkingNpc = (id: NpcSpotId): TalkingNpc | null => TALKING_NPCS.find((n) => n.id === id) ?? null;
