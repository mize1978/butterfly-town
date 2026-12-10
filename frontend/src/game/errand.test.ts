import { describe, expect, it } from "vitest";
import { TOWN } from "../test/town";
import { LOOP, TO_ALLEY, walkVia } from "../test/loop";
import { allowed } from "../core/world";
import {
  accept, BENCH, canAskAboutParts, collect, errandBadge, finish, missingParts, partHint, PART_IDS, PARTS, partSpot, partSpotId, partsInTown, place, restart, rotate, SHOP, shopReply, START, undo,
  type Outcome, type PartId, type Repair
} from "./errand";
import { SAMPLE_RESIDENT, TALK_RANGE } from "./sample-resident";
import { Session } from "./session";

const ONE = { key: "a", name: "住民a", pos: SAMPLE_RESIDENT.pos }; // 住民1人（以前の仮の住民と同じ位置）

const run = (s: Session, sec: number, dt = 1 / 60) => { for (let t = 0; t < sec; t += dt) s.tick(dt); };
// 押し続けて歩き、離して止まる
const walkTo = (s: Session, p: { x: number; y: number }, sec = 5) => { s.press(p); run(s, sec); s.release(); run(s, 0.3); };
const atShop = { x: 1480, y: 1260 }; // スクーター修理の店先の前（歩ける所）
// 部品のすぐそば（歩ける所。裏道の、部品の少し東）
const near = (id: PartId) => ({ x: PARTS[id].pos.x + 30, y: PARTS[id].pos.y });
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

// 操作をつなげる（途中で失敗したらテストを止める）
const chain = (r: Repair, ...ops: ((r: Repair) => Outcome)[]) => ops.reduce((acc, op) => { const o = op(acc); expect(o.ok, o.message).toBe(true); return o.next; }, r);
const allCollected = () => chain(START, accept, ...PART_IDS.map((id) => (r: Repair) => collect(r, id)));
// 正しい手順：後輪 → ベルトを90°回して → バッテリーを2回回して → カバー
const solve = (r: Repair) => chain(r,
  (x) => place(x, "wheel", "wheel"),
  (x) => rotate(x, "belt"), (x) => place(x, "belt", "belt"),
  (x) => rotate(x, "battery"), (x) => rotate(x, "battery"), (x) => place(x, "battery", "battery"),
  (x) => place(x, "cover", "cover"));

describe("スクーター修理と部品の置き場所", () => {
  it("店先の前と4つの部品のそばは歩けて、話せる（調べられる）距離に入れる", () => {
    expect(allowed(TOWN, atShop.x, atShop.y)).toBe(true);
    expect(dist(atShop, SHOP.pos)).toBeLessThan(SHOP.range!);
    for (const id of PART_IDS) {
      expect(allowed(TOWN, near(id).x, near(id).y), id).toBe(true);
      expect(dist(near(id), PARTS[id].pos), id).toBeLessThan(TALK_RANGE);
    }
  });

  it("出現位置からはどれも届かず、部品どうし・住民・店とは離れている（取り違えない）", () => {
    const all = [SAMPLE_RESIDENT.pos, SHOP.pos, BENCH.pos, ...PART_IDS.map((id) => PARTS[id].pos)];
    for (const p of all) expect(dist(p, TOWN.spawn)).toBeGreaterThan(TALK_RANGE);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) expect(dist(all[i], all[j])).toBeGreaterThan(150);
  });

  it("スクーター修理は店先の右端の前に立っても話せる（店先が横に広いので、話せる距離は 150）", () => {
    const rightEnd = { x: 1590, y: 1240 }; // 店先の右寄りの前（スクーターの右）
    expect(allowed(TOWN, rightEnd.x, rightEnd.y)).toBe(true);
    expect(dist(rightEnd, SHOP.pos)).toBeLessThanOrEqual(SHOP.range!);
    expect(partSpot("wheel").range).toBeUndefined(); // 部品は住民と同じ 120
  });
});

describe("依頼と部品集め", () => {
  it("依頼を受ける前は部品が街になく、拾えない", () => {
    expect(partsInTown(START)).toEqual([]);
    expect(collect(START, "wheel").ok).toBe(false);
  });

  it("受けると4つの部品が街に置かれ、拾った部品は街から消え、二度は拾えない", () => {
    let r = chain(START, accept);
    expect(partsInTown(r)).toEqual(PART_IDS);
    expect(accept(r).ok).toBe(false);
    r = chain(r, (x) => collect(x, "belt"));
    expect(partsInTown(r)).toEqual(["wheel", "battery", "cover"]);
    expect(collect(r, "belt").ok).toBe(false);
    expect(missingParts(r)).toEqual(["wheel", "battery", "cover"]);
  });

  it("スクーター修理の返答は、受ける前・集め途中・4つそろった・修理後で変わる", () => {
    expect(shopReply(START).action?.kind).toBe("accept");
    const part = chain(START, accept, (x) => collect(x, "wheel"));
    expect(shopReply(part).action).toBeUndefined(); // 作業台は店の裏。店先からは開かない
    expect(shopReply(part).lines.map((l) => l.text).join()).toContain("店の左の作業台");
    expect(shopReply(part).lines.map((l) => l.text).join()).toContain("駆動ベルト・バッテリー・サイドカバー");
    expect(shopReply(allCollected()).lines[0].text).toContain("4つそろった");
    const done = chain(solve(allCollected()), finish);
    expect(shopReply(done).action).toBeUndefined();
    expect(shopReply(done).lines.map((l) => l.text).join()).toContain("乗る機能は、まだこの版にはありません");
  });
});

describe("作業台：部品を合う場所にはめる", () => {
  it("正しい場所・順番・向きでだけはまり、4つはめるとエンジンをかけて修理完了（一度だけ）", () => {
    const r = solve(allCollected());
    expect(r.placed).toEqual(["wheel", "belt", "battery", "cover"]);
    const done = chain(r, finish);
    expect(done.done).toBe(true);
    expect(finish(done).ok).toBe(false);
    expect(undo(done).ok).toBe(false); // 直したスクーターは分解できない
  });

  it("違う場所・順番・向きでは、はまらずに理由を返し、部品はなくならない", () => {
    const r = allCollected();
    expect(place(r, "wheel", "belt")).toMatchObject({ ok: false, message: "形が合わないみたい。別の場所を試そう。" });
    expect(place(r, "belt", "belt").message).toBe("後輪を先に取り付けよう。");
    expect(place(r, "cover", "cover").message).toBe("後輪・駆動ベルト・バッテリーを先に取り付けよう。");
    const w = chain(r, (x) => place(x, "wheel", "wheel"));
    expect(place(w, "belt", "belt").message).toBe("向きが合わない。回転してガイドに合わせよう。");
    const b = chain(w, (x) => rotate(x, "belt"), (x) => place(x, "belt", "belt"));
    expect(place(b, "battery", "battery").message).toBe("＋端子が逆向き。回転して上に合わせよう。"); // 拾ったときは 180°
    expect(b.collected).toEqual(PART_IDS);
  });

  it("まだ拾っていない部品ははめられず、エンジンもかからない", () => {
    const r = chain(START, accept, (x) => collect(x, "wheel"));
    expect(place(r, "belt", "belt").message).toBe("この部品はまだ見つかっていません。");
    expect(finish(chain(r, (x) => place(x, "wheel", "wheel"))).ok).toBe(false);
  });

  it("回転は90°ずつで一周し、付けた部品は回せない", () => {
    let r = allCollected();
    for (const deg of [90, 180, 270, 0]) { r = chain(r, (x) => rotate(x, "belt")); expect(r.rotations.belt).toBe(deg); }
    r = chain(r, (x) => place(x, "wheel", "wheel"));
    expect(rotate(r, "wheel").ok).toBe(false);
  });

  it("ひとつ戻す・組み立て直すをしても、拾った部品は持ったまま", () => {
    const r = chain(allCollected(), (x) => place(x, "wheel", "wheel"), (x) => rotate(x, "belt"), (x) => place(x, "belt", "belt"));
    const back = chain(r, undo);
    expect(back.placed).toEqual(["wheel"]);
    const again = chain(r, restart);
    expect(again.placed).toEqual([]);
    expect(again.rotations).toEqual(START.rotations);
    expect(again.collected).toEqual(PART_IDS);
    expect(undo(again).ok).toBe(false);
  });
});

describe("街の中で依頼を進める", () => {
  it("店先で受け、商店の裏の裏道で4つの部品を拾い、店の左の作業台で直せる", () => {
    const s = new Session(TOWN, [ONE]);
    expect(s.nearSpot).toBeNull();
    expect(s.spots().map((p) => p.id)).toEqual(["resident-a", "shop", "bench"]);

    walkTo(s, atShop);
    expect(s.nearSpot).toBe("shop");
    expect(s.act(accept).ok).toBe(true);
    expect(s.spots()).toHaveLength(7);

    expect(walkVia(s, TO_ALLEY)).toBeNull();
    for (const id of [...PART_IDS].sort((a, b) => PARTS[b].pos.x - PARTS[a].pos.x)) {
      expect(walkVia(s, [near(id)]), id).toBeNull();
      expect(s.nearSpot, id).toBe(partSpotId(id));
      expect(s.act((r) => collect(r, id)).ok).toBe(true);
      expect(s.nearSpot).toBeNull(); // 拾った部品は街から消える
    }
    expect(s.spots().map((p) => p.id)).toEqual(["resident-a", "shop", "bench"]);

    expect(walkVia(s, [LOOP.alleyWest, LOOP.westLane, LOOP.shopsWest, LOOP.leftRoad, LOOP.bench])).toBeNull(); // 裏道の西から下りて、左の大通りから作業場へ
    expect(s.nearSpot).toBe("bench");
    expect(s.act((r) => ({ ok: true, next: solve(r), message: "" })).ok).toBe(true);
    expect(s.act(finish).ok).toBe(true);
    expect(s.repair.done).toBe(true);
  });

  it("合わない操作は状態を変えず、知らせもしない", () => {
    const s = new Session(TOWN, [ONE]);
    let calls = 0;
    s.subscribe(() => calls++);
    expect(s.act((r) => collect(r, "wheel")).ok).toBe(false);
    expect(calls).toBe(0);
    expect(s.repair).toBe(START);
    s.act(accept);
    expect(calls).toBeGreaterThan(0);
  });

  it("住民のそばでは今までどおり住民と話せる（店や部品と取り違えない）", () => {
    const s = new Session(TOWN, [ONE]);
    s.act(accept);
    walkTo(s, SAMPLE_RESIDENT.pos, 4);
    expect(s.nearSpot).toBe("resident-a");
  });
});

describe("スマホ：近くでタップするとすぐ開き、遠くでは案内だけ", () => {
  const onShop = { x: SHOP.pos.x, y: SHOP.pos.y - 150 };
  const onPart = (id: PartId) => ({ x: PARTS[id].pos.x, y: PARTS[id].pos.y - 10 });
  const opened = (s: Session) => { const ids: string[] = []; s.onOpen = (id) => ids.push(id); return ids; };

  it("近くの店（店先・看板の名札）・部品・住民をタップすると、その画面を開き、歩き出さない", () => {
    const s = new Session(TOWN, [ONE]);
    walkTo(s, atShop);
    const ids = opened(s), at = { ...s.sim.pos };
    const tag = { x: 1265, y: 768, w: 120, h: 27 };
    expect(s.tapSpot({ x: tag.x + 2, y: tag.y + 10 }, { shop: tag })).toBe(true);
    expect(s.tapSpot(onShop)).toBe(true);
    run(s, 0.5);
    expect(ids).toEqual(["shop", "shop"]);
    expect(s.sim.pos).toEqual(at);
    expect(s.sim.target).toBeNull();
    expect(s.selectedSpot).toBeNull();

    s.act(accept);
    expect(walkVia(s, [...TO_ALLEY, near("wheel")])).toBeNull();
    expect(s.tapSpot(onPart("wheel"))).toBe(true);
    expect(ids).toEqual(["shop", "shop", "part-wheel"]);

    const r = new Session(TOWN, [ONE]), rIds = opened(r);
    walkTo(r, SAMPLE_RESIDENT.pos, 4);
    expect(r.tapSpot({ x: SAMPLE_RESIDENT.pos.x, y: SAMPLE_RESIDENT.pos.y - 80 })).toBe(true);
    expect(rIds).toEqual(["resident-a"]);
  });

  it("店先の住民の方が近くても、店の話せる距離にいれば、店をタップすると店の画面を開く", () => {
    // 住民が店先のすぐ右にいるとき、店先の右寄りに立つと住民の方が近い（実機 390px で再現。一周できる街の座標に置き直した）
    const C = { key: "c", name: "住民c", pos: { x: 1640, y: 1230 } };
    const s = new Session(TOWN, [C]), ids = opened(s);
    const between = { x: 1560, y: 1230 };
    expect(allowed(TOWN, between.x, between.y)).toBe(true);
    walkTo(s, between);
    expect(dist(s.sim.pos, SHOP.pos)).toBeLessThanOrEqual(SHOP.range!);
    expect(s.nearSpot).toBe("resident-c"); // 一番近いのは住民
    expect(s.tapSpot(onShop)).toBe(true);
    expect(ids).toEqual(["shop"]);
    expect(s.tapSpot({ x: C.pos.x, y: C.pos.y - 80 })).toBe(true); // 住民も、そのまま開ける
    expect(ids).toEqual(["shop", "resident-c"]);
  });

  it("遠くでタップすると開かずに選び（案内用）、話せる距離まで歩いて止まる。着いたらタップで開ける", () => {
    // 390px で、店の前の石畳（店の当たり範囲）をタップしても歩かず、店へ近づけなかった
    const s = new Session(TOWN, [ONE]), ids = opened(s);
    expect(s.tapSpot(onShop)).toBe(true);
    expect(ids).toEqual([]);
    expect(s.selectedSpot).toBe("shop");
    expect(s.sim.target).not.toBeNull(); // 店へ向かって歩き出す
    run(s, 6);
    expect(dist(s.sim.pos, SHOP.pos)).toBeLessThanOrEqual(SHOP.range!);
    expect(dist(s.sim.pos, SHOP.pos)).toBeGreaterThan(SHOP.range! - 30); // 届いたところで止まる（店に重ならない）
    expect(s.sim.target).toBeNull();
    expect(ids).toEqual([]); // 着いても勝手には開かない
    expect(s.tapSpot(onShop)).toBe(true);
    expect(ids).toEqual(["shop"]);
  });

  it("店先の住民の方が近くても、遠くから店をタップして着いたら、話す相手は店（案内・名札の強調も店）", () => {
    // 390px：店をタップして着いても「住民cをタップすると話せます」と出て、店と話せることが分からなかった
    const C = { key: "c", name: "住民c", pos: { x: 1640, y: 1230 } };
    const s = new Session(TOWN, [C]);
    walkTo(s, { x: 1660, y: 1300 });
    expect(s.nearSpot).toBe("resident-c");
    s.tapSpot(onShop);
    run(s, 6);
    expect(dist(s.sim.pos, SHOP.pos)).toBeLessThanOrEqual(SHOP.range!);
    expect(s.nearSpot).toBe("shop");
    walkTo(s, C.pos, 2); // 自分で歩き直したら、いつもどおり一番近い相手に戻る
    expect(s.nearSpot).toBe("resident-c");
  });

  it("歩いている途中で地面をタップしたら、そちらへ行き先を変える（店では止まらない）", () => {
    const s = new Session(TOWN, [ONE]);
    s.tapSpot(onShop);
    run(s, 0.3);
    s.goTo(TOWN.spawn);
    expect(s.selectedSpot).toBeNull();
    run(s, 6);
    expect(dist(s.sim.pos, TOWN.spawn)).toBeLessThan(20);
  });

  it("選んだ案内は消せる", () => {
    const s = new Session(TOWN, [ONE]);
    s.tapSpot(onShop);
    s.clearSelection();
    expect(s.selectedSpot).toBeNull();
  });

  it("部品は依頼を受ける前は当たらず、拾うと当たらなくなり、選択も外れる", () => {
    const s = new Session(TOWN, [ONE]);
    expect(s.tapSpot(onPart("cover"))).toBe(false);
    s.act(accept);
    expect(s.tapSpot(onPart("cover"))).toBe(true);
    expect(s.selectedSpot).toBe("part-cover");
    s.act((r) => collect(r, "cover"));
    expect(s.selectedSpot).toBeNull();
    expect(s.tapSpot(onPart("cover"))).toBe(false);
  });

  it("会話中（止めている間）はタップしても開かない", () => {
    const s = new Session(TOWN, [ONE]);
    walkTo(s, atShop);
    const ids = opened(s);
    s.pause();
    expect(s.tapSpot(onShop)).toBe(false);
    expect(ids).toEqual([]);
  });
});

describe("情報欄の依頼の札（#66）", () => {
  it("依頼を受ける前から、次にすること「スクーター修理屋で話を聞く」を出す", () => {
    expect(errandBadge(START)).toBe("スクーター修理屋で話を聞く");
  });

  it("受けた後・部品がそろった後・修理完了後の札は、これまでどおり", () => {
    const accepted = chain(START, accept);
    expect(errandBadge(accepted)).toBe("依頼：部品 0/4");
    expect(errandBadge(chain(accepted, (r) => collect(r, "wheel")))).toBe("依頼：部品 1/4");
    const all = allCollected();
    expect(errandBadge(all)).toBe("依頼：部品 4/4・店の左の作業台へ");
    expect(errandBadge(finish(solve(all)).next)).toBe("依頼：スクーター修理完了");
  });
});

describe("住民に聞く「部品のこと」（#64）", () => {
  const KEYS = ["a", "b", "c"]; // 街の住民3人

  it("「部品のこと」は依頼を受けてから修理が終わるまでだけ聞ける", () => {
    expect(canAskAboutParts(START)).toBe(false);
    const accepted = chain(START, accept);
    expect(canAskAboutParts(accepted)).toBe(true);
    expect(canAskAboutParts(allCollected())).toBe(true);
    expect(canAskAboutParts(finish(solve(allCollected())).next)).toBe(false);
  });

  it("返事は、まだ見つけていない部品のヒント（見つけた部品のヒントは出さない）", () => {
    let r = chain(START, accept);
    for (let n = 0; n < PART_IDS.length; n++) {
      for (const key of KEYS) {
        const h = partHint(r, key);
        expect(h.part, `${n}個目・住民${key}`).not.toBeNull();
        expect(r.collected).not.toContain(h.part);
      }
      r = chain(r, (x) => collect(x, partHint(x, "a").part!)); // ヒントの部品を拾って次へ
    }
  });

  it("部品が2つ以上残っていれば、住民によって違う部品のヒントを聞ける", () => {
    const accepted = chain(START, accept);
    expect(new Set(KEYS.map((k) => partHint(accepted, k).part)).size).toBeGreaterThan(1);
  });

  it("ヒントは場所の名前を直接言わず、場所の特徴で言う", () => {
    const accepted = chain(START, accept);
    for (const id of PART_IDS) {
      const r = chain(accepted, ...PART_IDS.filter((x) => x !== id).map((x) => (s: Repair) => collect(s, x))); // id だけ残す
      const h = partHint(r, "a");
      expect(h.part).toBe(id);
      const text = h.lines.map((l) => l.text).join("");
      expect(text, id).not.toContain(PARTS[id].where);
      expect(h.lines[0].speaker).toBe("resident");
    }
  });

  it("全部見つけたら、ヒントの代わりに作業台へ行くよう返す", () => {
    const h = partHint(allCollected(), "b");
    expect(h.part).toBeNull();
    expect(h.lines.map((l) => l.text).join("")).toContain("作業台");
  });
});
