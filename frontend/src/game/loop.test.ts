// 一周できる街：街全体の絵（蝶の町、工事中の新道・3000×2098）を地図にそのまま置き、絵に描かれた石畳だけを歩ける。
// 修理店の店先 → 右の道 → 商店の通り（東から西へ）→ 左の大通り → 作業場 → 店先と回れる。
// 裏道（商店の裏）へは商店の通りの西の下り道からだけ上がる（工事中の柵の左は通れない・2026-12-11）。
// 部品は裏道で拾い、西の下り道へ戻って、修理店の左の作業場の作業台へ持っていく
import { describe, expect, it } from "vitest";
import { allowed, inside, walkableAt, type Point } from "../core/world";
import { TOWN } from "../test/town";
import { ALLEY_TO_BENCH, CLOCKWISE, LOOP, TO_ALLEY, walkVia } from "../test/loop";
import { accept, BENCH, collect, PART_IDS, PARTS, SHOP } from "./errand";
import { SAMPLE_RESIDENT } from "./sample-resident";
import { Session } from "./session";

// 歩ける場所を 20 ごとの格子でたどり、start から行ける格子点の集まりを返す（skip の範囲は通れないものとする）
type Box = { x: number; y: number; w: number; h: number };
function reach(start: Point, ...skip: Box[]): Set<string> {
  const G = 10, key = (x: number, y: number) => `${x},${y}`;
  const ok = (x: number, y: number) => allowed(TOWN, x, y) && !skip.some((b) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h);
  const sx = Math.round(start.x / G) * G, sy = Math.round(start.y / G) * G;
  const seen = new Set<string>([key(sx, sy)]), queue: [number, number][] = [[sx, sy]];
  while (queue.length) {
    const [x, y] = queue.pop()!;
    for (const [dx, dy] of [[G, 0], [-G, 0], [0, G], [0, -G]]) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      if (!seen.has(k) && ok(nx, ny)) { seen.add(k); queue.push([nx, ny]); }
    }
  }
  return seen;
}
const reaches = (set: Set<string>, p: Point) => [...set].some((k) => { const [x, y] = k.split(",").map(Number); return Math.hypot(x - p.x, y - p.y) <= 20; });

describe("一周できる街の地図（街全体の絵）", () => {
  it("街全体の絵を、街の地図の大きさのまま左上から置く（人物の縮尺は広場の絵と同じ）", () => {
    expect(TOWN.size).toEqual({ width: 3000, height: 2098 });
    expect(TOWN.backdrop).toEqual({ x: 0, y: 0, width: 3000, height: 2098 });
    expect(TOWN.scenery ?? []).toEqual([]); // 仮の絵（箱の建物・坂・提灯・札）は描かない
  });

  it("道順の地点・出現位置・住民・店先・作業台・部品は、どれも立てる石畳の上にある", () => {
    const pts: [string, Point][] = [
      ...Object.entries(LOOP), ["spawn", TOWN.spawn], ["resident", SAMPLE_RESIDENT.pos], ["bench", BENCH.pos],
      ...PART_IDS.map((id) => [id, PARTS[id].pos] as [string, Point])
    ];
    for (const [name, p] of pts) expect(allowed(TOWN, p.x, p.y), name).toBe(true);
  });

  it("出現位置から、どの地点へも歩いて行ける", () => {
    const seen = reach(TOWN.spawn);
    for (const [name, p] of Object.entries(LOOP)) expect(reaches(seen, p), name).toBe(true);
  });

  it("絵で通れない所（建物・店の中・運河・橋の手すり・植え込み・屋台・工事中の柵とその先）は歩けない", () => {
    for (const [name, x, y] of [
      ["修理店の中（スクーター）", 1400, 1050], ["作業台", 730, 950], ["パン屋の中", 1450, 470], ["花屋の中", 1950, 470], ["雑貨屋の中", 2450, 470],
      ["カフェ", 550, 400], ["商店の屋根（裏道と通りの間）", 1800, 300], ["運河", 900, 1500], ["橋の手すり", 1100, 1265],
      ["真ん中の植え込み", 2150, 1450], ["右の家並み", 2500, 1000], ["左の家並み", 150, 1000],
      ["屋台（左）", 850, 1850], ["屋台（真ん中）", 1370, 1850], ["屋台（右）", 1820, 1850],
      ["工事中の柵", 2800, 380], ["工事中の道（柵の先）", 2850, 230]
    ] as const) expect(walkableAt(TOWN, x, y), name).toBe(false);
    expect(reaches(reach(TOWN.spawn), { x: 2850, y: 230 })).toBe(false);
  });

  it("見えている石畳は歩ける（工事中の柵などで、はっきりふさいだ所を除く）", () => {
    for (const [name, x, y] of [
      ["カフェの左を上がる道", 200, 350], ["カフェの左を上がる道（上の端）", 250, 170], ["カフェの左下の角", 380, 595],
      ["カフェの右の石畳", 1030, 500], ["右の道の右寄り（街灯の左）", 2160, 800], ["右の道の下（ベンチの左）", 2150, 1200],
      ["広場の右（植え込みの上）", 2030, 1300], ["左の大通りの下（屋台の左）", 400, 1760], ["ピンクの花と街灯の間", 430, 1930],
      ["屋台の東の広い所", 2250, 1800], ["屋台の東の下（植木鉢の左）", 2220, 1960], ["裏道の上寄り", 1800, 137], ["裏道の下寄り", 1800, 174],
      ["商店の通りの下寄り（パン屋の前）", 1350, 642], ["商店の通りの下寄り（雑貨屋の前）", 2400, 650]
    ] as const) expect(walkableAt(TOWN, x, y), name).toBe(true);
    // はっきりふさいだ所の向こうへは行けない
    expect(walkableAt(TOWN, 2850, 230)).toBe(false); // 工事中の柵の先
  });

  it("裏道の後ろ（南）の屋根の上の煙突・飾り・草は、人物の手前に描く（裏道を歩くと、足元が煙突の奥に隠れる）", () => {
    const fg = TOWN.foreground;
    const covered = (x: number, y: number) => fg.some((p) => inside(x, y, p));
    for (const [name, x, y] of [["パン屋の煙突", 1420, 160], ["花屋の煙突", 1945, 150], ["屋根の飾り", 2275, 165], ["屋根の上の草", 1660, 165]] as const) {
      expect(walkableAt(TOWN, x, y), name).toBe(true); // 裏道の上（足元が来る所）
      expect(covered(x, y), name).toBe(true);
    }
    // 何も無い所の裏道は隠さない（足元が見える）。店の前の通りや広場も隠さない
    for (const [x, y] of [[1500, 160], [2000, 150], [1350, 640], [1600, 1300], [1100, 400]]) expect(covered(x, y), `${x},${y}`).toBe(false);
  });

  it("足元の円は石畳に収まる：壁・花壇・鉢・柵・街灯の上には立てない（工事中の柵の左で、石壁の上を歩けた）", () => {
    for (const [name, x, y] of [
      ["工事中の柵の左の石壁（上）", 2686, 200], ["工事中の柵の左の石壁（下）", 2676, 280], ["工事中の柵の左の柱", 2668, 380],
      ["柵の左の家の壁", 2608, 380], ["柵の左支柱と商店の間（2026-12-11 から通れない）", 2640, 400], ["カフェの左の道の花壇", 180, 225], ["カフェの左の道の紫陽花の鉢", 312, 472], ["紫陽花の鉢の左（人物の体が鉢に重なる）", 262, 480],
      ["カフェのテラスの石垣", 372, 532], ["西の下り道の右の鉢", 1172, 505], ["西の下り道の街灯", 1235, 252],
      ["作業台の前のタイヤ", 660, 1014], ["広場の右の花壇の左の面", 1898, 1420], ["左の大通りの紫陽花の鉢", 294, 1400],
      ["カフェの道の左下のピンクの花", 240, 505], ["柵の左の道の上のピンクの花", 2688, 160], ["裏道の東の端のピンクの花", 2672, 150]
    ] as const) expect(allowed(TOWN, x, y), name).toBe(false);
    // 柵の左の曲がり道（裏道の東の端から柵の上の行き止まりまで）は、足元の円が通れる
    for (const [x, y] of [[2640, 300], [2640, 200]]) expect(allowed(TOWN, x, y), `${x},${y}`).toBe(true);
  });

  it("裏道の東の曲がり角：縁石の外（石垣とピンクの花壇）には立てず、縁石の内側の曲がった石畳は通れる（花壇の上に足が浮いて見えた）", () => {
    for (const [name, x, y] of [
      ["花壇（写真の位置）", 2640, 150], ["花壇の左の石垣", 2620, 150], ["縁石の外の石垣", 2660, 180], ["曲がり角の上の石垣", 2600, 145],
      ["曲がり角の上の石垣（西寄り）", 2560, 140]
    ] as const) expect(allowed(TOWN, x, y), name).toBe(false);
    for (const [name, x, y] of [
      ["曲がり角の内側", 2600, 182], ["曲がり角の中ほど", 2630, 200], ["曲がり角の下", 2655, 240], ["曲がり角の上の石畳", 2560, 165], ["裏道の東寄り", 2450, 155]
    ] as const) expect(allowed(TOWN, x, y), name).toBe(true);
  });

  it("輪になっている：右の道をふさいでも左回りで、左の大通りをふさいでも右回りで、裏道へ行ける", () => {
    const right = { x: 1950, y: 760, w: 310, h: 60 }, left = { x: 280, y: 760, w: 260, h: 60 };
    expect(reaches(reach(LOOP.shopFront, right), LOOP.alleyEast)).toBe(true);
    expect(reaches(reach(LOOP.shopFront, left), LOOP.alleyEast)).toBe(true);
    expect(reaches(reach(LOOP.shopFront, right, left), LOOP.alleyEast)).toBe(false); // 両方ふさぐと行けない（近道は無い）
  });

  // 工事中の柵の左支柱と商店の間（裏道の東の上り口だった所）は、柵の向こうへ抜けて見えるので通れなくした（2026-12-11）。
  // 裏道へは商店の通りの西の下り道からだけ入る
  it("裏道へは西の下り道からだけ入れる：西の下り道をふさぐと、柵の手前からも店先からも裏道へ行けない", () => {
    const westLane = { x: 1000, y: 300, w: 200, h: 60 }; // 西の下り道の中ほど
    expect(reaches(reach(LOOP.shopFront), LOOP.alleyEast), "ふさがなければ行ける").toBe(true);
    expect(reaches(reach(LOOP.cornerEast, westLane), LOOP.alleyEast), "柵の手前から").toBe(false);
    expect(reaches(reach(LOOP.shopFront, westLane), LOOP.alleyWest), "店先から").toBe(false);
    for (const [name, x, y] of [["柵の左支柱と商店の間", 2638, 400], ["同じ隙間の上", 2638, 340], ["隙間の下の端", 2640, 440]] as const) {
      expect(allowed(TOWN, x, y), name).toBe(false);
    }
  });

  it("店先の前の石畳をタップすると歩ける：店の絵のタップ範囲（会話を開く）が、立てる石畳にかからない", () => {
    const s = new Session(TOWN), h = SHOP.hit;
    for (let x = SHOP.pos.x + h.x; x <= SHOP.pos.x + h.x + h.w; x += 4) {
      for (let y = SHOP.pos.y + h.y; y <= SHOP.pos.y + h.y + h.h; y += 4) {
        if (allowed(TOWN, x, y)) expect(s.tapSpot({ x, y }), `${x},${y}`).toBe(false);
      }
    }
  });

  it("実際に歩いて、店先から一周して店先へ戻れる（角で引っかからない）", () => {
    expect(walkVia(new Session(TOWN), CLOCKWISE)).toBeNull();
  });

  it("逆回りにも一周できる", () => {
    expect(walkVia(new Session(TOWN), [...CLOCKWISE].reverse())).toBeNull();
  });

  // 一周の確認で届かなかった2か所（見えている石畳をタップしても、途中で止まった）。
  // どちらも、つなぎ目の歩ける範囲が足元の円より狭く、どう歩いても通れなかった（地図を絵の石畳に合わせて広げた）。
  // 屋台の間の上の端では、さらに角を曲がれずに止まった（すぐ横へずれれば進める側へ寄るようにした）
  it("見えている道の先へ行ける：カフェの左を上がる道と、屋台の東の広い所（つなぎ目が足元の円より狭かった）", () => {
    const seen = reach(TOWN.spawn);
    expect(reaches(seen, { x: 200, y: 350 }), "カフェの左を上がる道").toBe(true);
    expect(reaches(seen, { x: 2420, y: 1500 }), "屋台の東の広い所（植え込みの右）").toBe(true);
  });

  it("届かなかった2か所を、同じ出発点から同じ所をタップして、実際に歩いて着ける", () => {
    const a = new Session(TOWN);
    expect(walkVia(a, [LOOP.shopFront, LOOP.bench, LOOP.leftRoad, LOOP.shopsWest])).toBeNull();
    expect(walkVia(a, [{ x: 210, y: 270 }]), "カフェの前 → 左上の道").toBeNull();
    const b = new Session(TOWN);
    expect(walkVia(b, [LOOP.shopFront, LOOP.festival])).toBeNull();
    expect(walkVia(b, [{ x: 2152, y: 1734 }]), "屋台の間 → 右の提灯の下").toBeNull();
  });

  it("広場から屋台の間を通って、祭りの通りへ下りられる", () => {
    expect(walkVia(new Session(TOWN), [LOOP.shopFront, LOOP.festival, LOOP.festivalRoad])).toBeNull();
  });
});

describe("商店の裏で部品を拾い、作業台へ戻る", () => {
  it("4つの部品は裏道（商店の裏）に置かれ、作業台は修理店の左の作業場にある", () => {
    for (const id of PART_IDS) {
      expect(PARTS[id].pos.y, id).toBeLessThan(200);
      expect(PARTS[id].where, id).toMatch(/上の道/);
    }
    expect(BENCH.pos.x).toBeLessThan(SHOP.pos.x - 500); // 店先の左
  });

  it("店先で依頼を受け、裏道で4つ拾い、作業台の前で作業台を使える（店先からは作業台を開かない）", () => {
    const s = new Session(TOWN);
    expect(s.spots().map((p) => p.id)).toEqual(["shop", "bench"]); // 住民は Rails の場所から置く（この試験では置かない）
    expect(walkVia(s, [LOOP.shopFront])).toBeNull();
    expect(s.nearSpot).toBe("shop");
    expect(s.act(accept).ok).toBe(true);

    // 左の大通りから西の下り道を上がって裏道へ入り、西から東へ拾っていく
    expect(walkVia(s, TO_ALLEY)).toBeNull();
    const order = [...PART_IDS].sort((a, b) => PARTS[a].pos.x - PARTS[b].pos.x);
    for (const id of order) {
      expect(walkVia(s, [{ x: PARTS[id].pos.x + 30, y: PARTS[id].pos.y }]), id).toBeNull();
      expect(s.nearSpot, id).toBe(`part-${id}`);
      expect(s.act((r) => collect(r, id)).ok).toBe(true);
    }
    expect(s.repair.collected).toHaveLength(4);

    // 裏道を西へ戻り、西の下り道から下りて、左の大通りから作業場へ
    expect(walkVia(s, ALLEY_TO_BENCH)).toBeNull();
    expect(s.nearSpot).toBe("bench");
    expect(walkVia(s, [LOOP.shopFront])).toBeNull();
    expect(s.nearSpot).toBe("shop");
  });
});
