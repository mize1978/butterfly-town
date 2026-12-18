// 固定NPC 3人（#107・2026-12-15 みぜ決定）：修理屋ルカ・パン屋の店主ミント・広場の常連ソラ。
// 3人とも決まった場所に立ち、決まったセリフで話す。AI 住民（Rails の住民・時間帯の判断・会話の回数）には入れない。
// 置き場所は「修理屋の店先・パン屋の前・広場の西端」を基本に、通る道と今のタップ操作（店・作業台・部品・住民）をふさがない位置
import { describe, expect, it } from "vitest";
import { allowed, type Point } from "../core/world";
import { TOWN } from "../test/town";
import art from "../core/resident-art.json";
import manifest from "../../scripts/art-manifest.json";
import { BENCH, isResidentSpot, PART_IDS, PARTS, partSpot, SHOP, shopReply, START, type Spot } from "./errand";
import { LANDMARKS } from "./landmarks";
import { residentName } from "./residents";
import { RESIDENT_HIT } from "./sample-resident";
import { Session } from "./session";
import { FIXED_NPCS, LUKA, MINT, npcSpot, SORA, TALKING_NPCS } from "./fixed-npcs";

type Box = { x0: number; y0: number; x1: number; y1: number };
const boxOf = (s: Spot): Box => ({ x0: s.pos.x + s.hit.x, y0: s.pos.y + s.hit.y, x1: s.pos.x + s.hit.x + s.hit.w, y1: s.pos.y + s.hit.y + s.hit.h });
const overlap = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const residentBox = (p: Point): Box => ({ x0: p.x - RESIDENT_HIT.halfW, y0: p.y - RESIDENT_HIT.top, x1: p.x + RESIDENT_HIT.halfW, y1: p.y + RESIDENT_HIT.bottom });
const stands = Object.values(TOWN.places).flatMap((p) => p.stands);
const withNpcs = () => new Session(TOWN, [], TALKING_NPCS);
const run = (s: Session, sec: number) => { for (let t = 0; t < sec; t += 1 / 60) s.tick(1 / 60); };

describe("固定NPC 3人の名前とセリフ", () => {
  it("名前はルカ・ミント・ソラで、住民・店・作業台・部品・地図の場所の名前と重ならない", () => {
    const names = FIXED_NPCS.map((n) => n.name);
    expect(names).toEqual(["ルカ", "ミント", "ソラ"]);
    const taken = [...["a", "b", "c"].map(residentName), SHOP.name, BENCH.name, ...PART_IDS.map((id) => PARTS[id].name), ...LANDMARKS.map((l) => l.name)];
    for (const n of names) expect(taken.some((t) => t === n || t.includes(n))).toBe(false);
  });

  it("ミントとソラは決まったセリフを1つ話す（言葉はみぜの指定どおり）", () => {
    expect(MINT.lines.map((l) => l.text)).toEqual(["いらっしゃい！焼きたてのパンの香りって、元気が出るでしょ？"]);
    expect(SORA.lines.map((l) => l.text)).toEqual(["商店の上の道には、左の坂道から行けるんだよ"]);
    for (const n of TALKING_NPCS) expect(n.lines.every((l) => l.speaker === "resident")).toBe(true);
  });

  it("ルカはスクーター修理の人：依頼の中身（4つの部品・作業台の場所・依頼を受ける）は変えず、ルカの言葉として話す", () => {
    const first = shopReply(START);
    expect(first.lines[0].text).toContain("ルカ");
    expect(first.action?.kind).toBe("accept");
    expect(first.lines.map((l) => l.text).join()).toContain("後輪・駆動ベルト・バッテリー・サイドカバー");
    expect(first.lines.map((l) => l.text).join()).toContain("作業台");
  });
});

describe("固定NPCの置き場所（通る道と今のタップ操作をふさがない）", () => {
  it("ルカはスクーター修理の店先に立ち、体は店の当たり範囲の中（ルカを押すと、今までどおり店の会話が開く）", () => {
    const shop = boxOf(SHOP), body = residentBox(LUKA.pos);
    expect(body.x0 >= shop.x0 && body.x1 <= shop.x1 && body.y0 >= shop.y0).toBe(true);
    expect(LUKA.pos.y).toBeLessThanOrEqual(shop.y1); // 店の前の石畳（歩ける）には立たない
    const s = withNpcs();
    s.sim.pos = { ...SHOP.pos };
    const opened: string[] = [];
    s.onOpen = (id) => opened.push(id);
    expect(s.tapSpot({ x: LUKA.pos.x, y: LUKA.pos.y - 100 })).toBe(true);
    expect(opened).toEqual(["shop"]);
  });

  it("ミントはパン屋の前（パン屋の店先の幅の中）、ソラは広場の西の端に立つ", () => {
    expect(MINT.pos.x).toBeGreaterThanOrEqual(1380);
    expect(MINT.pos.x).toBeLessThanOrEqual(1580);
    expect(MINT.pos.y).toBeGreaterThan(560);
    expect(MINT.pos.y).toBeLessThan(640);
    const plazaWest = Math.min(...TOWN.places.plaza.stands.map((p) => p.x));
    expect(SORA.pos.x).toBeLessThan(plazaWest);
    expect(Math.abs(SORA.pos.y - TOWN.places.plaza.stands[0].y)).toBeLessThan(200);
  });

  it("ミントの当たり範囲は、商店の前の通り（歩ける一本道）にかからない：通りの地面を押せば今までどおり歩く", () => {
    const b = boxOf(npcSpot(MINT));
    for (let y = Math.floor(b.y0); y <= b.y1; y += 2) for (let x = Math.floor(b.x0); x <= b.x1; x += 4) expect(allowed(TOWN, x, y), `${x},${y}`).toBe(false);
  });

  it("当たり範囲が、店・作業台・部品・住民の立ち位置と重ならない", () => {
    const others = [SHOP, BENCH, ...PART_IDS.map(partSpot)].map(boxOf);
    for (const n of TALKING_NPCS) {
      const b = boxOf(npcSpot(n));
      for (const o of others) expect(overlap(b, o)).toBe(false);
      for (const p of stands) expect(overlap(b, residentBox(p)), `${n.name} と立ち位置 ${p.x},${p.y}`).toBe(false);
    }
  });

  it("名札が住民の名札と重ならないよう、住民の立ち位置・開始地点から横に十分離れている", () => {
    for (const n of FIXED_NPCS) {
      for (const p of stands) expect(Math.abs(n.pos.x - p.x) >= 120 || Math.abs(n.pos.y - p.y) >= 80, `${n.name} と ${p.x},${p.y}`).toBe(true);
      expect(Math.hypot(n.pos.x - TOWN.spawn.x, n.pos.y - TOWN.spawn.y)).toBeGreaterThan(120);
    }
  });

  // 街の移動は道を探さない（押した方へまっすぐ歩く）ので、同じ通り・広場の 300px ほど離れた所から押す
  const FROM: Record<string, Point> = { "npc-mint": { x: 1770, y: 615 }, "npc-sora": { x: 1800, y: 1560 } };
  it("同じ通り・広場の離れた所からミント・ソラを押すと、話せる距離まで歩いて止まる（勝手には開かない）。そこで押すと、その人の会話が開く", () => {
    for (const n of TALKING_NPCS) {
      const s = withNpcs(), opened: string[] = [];
      s.onOpen = (id) => opened.push(id);
      expect(allowed(TOWN, FROM[n.id].x, FROM[n.id].y)).toBe(true);
      s.sim.pos = { ...FROM[n.id] };
      run(s, 0.5);
      expect(s.nearSpot).toBeNull();
      expect(s.tapSpot({ x: n.pos.x, y: n.pos.y - 60 })).toBe(true);
      run(s, 25);
      expect(s.nearSpot, n.name).toBe(n.id);
      expect(opened).toEqual([]);
      run(s, 0.5);
      expect(s.tapSpot({ x: n.pos.x, y: n.pos.y - 60 })).toBe(true);
      expect(opened).toEqual([n.id]);
    }
  });
});

describe("固定NPCは AI 住民に入らない", () => {
  it("住民ではない（会話の回数・住民の API の対象外）。時間帯を進めて住民を置き直しても、同じ場所にいる", () => {
    const s = withNpcs();
    for (const n of TALKING_NPCS) {
      expect(isResidentSpot(n.id)).toBe(false);
      expect(s.spots().find((p) => p.id === n.id)?.pos).toEqual(n.pos);
    }
    s.setResidents([{ key: "a", name: residentName("a"), pos: { ...TOWN.places.plaza.stands[0] } }]);
    s.setResidents([]);
    for (const n of TALKING_NPCS) expect(s.spots().find((p) => p.id === n.id)?.pos).toEqual(n.pos);
    expect(s.residents).toEqual([]);
  });

  it("体験見本（固定NPCを渡さない Session）には出ない", () => {
    expect(new Session(TOWN).spots().some((p) => p.id.startsWith("npc-"))).toBe(false);
  });
});

describe("固定NPCの立ち絵", () => {
  it("3人の絵は住民と同じ倍率で描き、子ども（ソラ）は大人の7割ほどの背丈。完成素材の一覧（SHA-256）に入っている", () => {
    const npcs = (art as unknown as { npcs: Record<string, { file: string; figureH: number }> }).npcs;
    expect(Object.keys(npcs).sort()).toEqual(FIXED_NPCS.map((n) => n.art).sort());
    const h = (k: string) => npcs[k].figureH;
    expect(h(SORA.art) / h(LUKA.art)).toBeGreaterThan(0.6);
    expect(h(SORA.art) / h(LUKA.art)).toBeLessThan(0.8);
    for (const n of FIXED_NPCS) expect(Object.keys(manifest)).toContain(`${npcs[n.art].file}.png`);
  });
});
