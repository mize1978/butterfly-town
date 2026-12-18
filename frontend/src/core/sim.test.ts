import { describe, expect, it } from "vitest";
import { TOWN } from "../test/town";
import { WALK } from "./motion";
import { Sim } from "./sim";
import { allowed, DEAD_ZONE } from "./world";

const run = (s: Sim, sec: number, dt = 1 / 60) => { for (let t = 0; t < sec; t += dt) s.step(dt); };

describe("徒歩の移動", () => {
  it("出現位置から始まり、押している地点の方へ歩く", () => {
    const s = new Sim(TOWN);
    expect(s.pos).toEqual(TOWN.spawn);
    s.press({ x: TOWN.spawn.x + 200, y: TOWN.spawn.y });
    run(s, 0.5);
    expect(s.pos.x).toBeGreaterThan(TOWN.spawn.x + 40);
    expect(s.moving).toBe(true);
    expect(s.heading).toBe("e");
  });

  it(`${WALK.accel}秒で最高速度 ${WALK.walkSpeed} に達し、それより速くならない`, () => {
    const s = new Sim(TOWN);
    s.press({ x: TOWN.spawn.x + 300, y: TOWN.spawn.y });
    run(s, WALK.accel + 0.02);
    expect(s.speed).toBeCloseTo(WALK.walkSpeed, 5);
    run(s, 0.3);
    expect(s.speed).toBeLessThanOrEqual(WALK.walkSpeed);
  });

  it("離すと減速して止まり、止まると接地コマの距離にそろう", () => {
    const s = new Sim(TOWN);
    s.press({ x: TOWN.spawn.x + 300, y: TOWN.spawn.y });
    run(s, 0.5);
    s.release();
    const at = s.pos.x;
    run(s, WALK.decel + 0.05);
    expect(s.moving).toBe(false);
    expect(s.pos.x - at).toBeLessThan(10); // 離してからの滑りは小さい
    expect(s.gaitDistance % (WALK.frameDist * 2)).toBe(0);
  });

  it("押している地点で行き過ぎずに止まる", () => {
    const s = new Sim(TOWN), goal = { x: TOWN.spawn.x + 60, y: TOWN.spawn.y };
    s.press(goal);
    run(s, 2);
    expect(s.moving).toBe(false);
    expect(s.pos.x).toBeLessThanOrEqual(goal.x);
  });

  it("ランダムな押し離しを続けても、歩ける範囲から出ない", () => {
    const s = new Sim(TOWN);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 5000; i++) {
      if (i % 20 === 0) rnd() < 0.8 ? s.press({ x: rnd() * TOWN.size.width, y: rnd() * TOWN.size.height }) : s.release();
      s.step(rnd() * 0.08);
      expect(allowed(TOWN, s.pos.x, s.pos.y)).toBe(true);
    }
  }, 30_000); // 5,000回の通行判定を行うため、CIの実行速度を考慮する

  it("時間が大きく飛んでも、1回の更新で進む距離は上限で抑える", () => {
    const s = new Sim(TOWN);
    s.press({ x: TOWN.spawn.x + 300, y: TOWN.spawn.y });
    run(s, 0.5);
    const at = s.pos.x;
    s.step(5);
    expect(s.pos.x - at).toBeLessThanOrEqual(WALK.walkSpeed * 0.05 + 1e-9);
  });
});

describe("目的地を決めて歩く（goTo：タップした場所まで歩く）", () => {
  it("離さなくても目的地まで歩き、着いたら止まって目的地を消す", () => {
    const s = new Sim(TOWN), to = { x: TOWN.spawn.x - 150, y: TOWN.spawn.y }; // 立てる地点（右へ +150 は広場の右の植え込みの外）
    expect(allowed(TOWN, to.x, to.y)).toBe(true);
    s.goTo(to);
    run(s, 3);
    expect(Math.hypot(s.pos.x - to.x, s.pos.y - to.y)).toBeLessThan(DEAD_ZONE + 1);
    expect(s.target).toBeNull();
    expect(s.moving).toBe(false);
  });
  it("斜めの目的地でも、手前で止まったまま「向かっている」状態が残らない（実測：1080,510 へ向かうと 9.0000…で止まった）", () => {
    const s = new Sim(TOWN);
    s.pos = { x: 824.2776578946218, y: 552.6577987715784 }; // 見本で実際に歩き始めた位置
    s.goTo({ x: 1080, y: 510 });
    run(s, 4);
    expect(s.moving).toBe(false);
    expect(s.target).toBeNull();
  });
  it("歩ける範囲の外を目的地にしても、壁で止まって目的地を消す（押し続けない）", () => {
    const s = new Sim(TOWN);
    s.goTo({ x: TOWN.spawn.x, y: 0 });
    run(s, 8);
    expect(s.target).toBeNull();
    expect(s.moving).toBe(false);
  });
  it("通りの継ぎ目に立って、斜め先の別の通りをタップしても、引っかからずに縁に沿って進む（ブラウザで、継ぎ目で斜めにタップすると一歩も動かなかった）", () => {
    const s = new Sim(TOWN);
    s.pos = { x: 1090, y: 560 }; // 西の下り道（裏道から商店の通りへ下りる道）の下の端。左下の商店の通りの西へは、まっすぐには進めない
    expect(allowed(TOWN, s.pos.x, s.pos.y)).toBe(true);
    s.goTo({ x: 760, y: 600 }); // 商店の通りの西（カフェの前）
    run(s, 6);
    expect(Math.hypot(s.pos.x - 760, s.pos.y - 600)).toBeLessThan(DEAD_ZONE + 1);
  });
  it("斜めの縁に向かって歩いても、縁に沿って目的地まで進む（店先から作業台をタップすると、店の左下の花壇の斜めの縁で止まった）", () => {
    const s = new Sim(TOWN);
    s.pos = { x: 1469, y: 1262 }; // 店先の前
    s.goTo({ x: 730, y: 1040 }); // 作業台の前（まっすぐ進むと、花壇の斜めの縁に沿う向き）
    run(s, 10);
    expect(Math.hypot(s.pos.x - 730, s.pos.y - 1040)).toBeLessThan(DEAD_ZONE + 1);
  });
  it("細い通りの角で、目的地がほぼ真横でも、少しずれた向きへ寄ってから曲がる（下り道の下の端から商店の通りの西をタップすると、角で止まった）", () => {
    const s = new Sim(TOWN);
    s.pos = { x: 1006, y: 591 }; // 西の下り道の下の端（商店の通りより少し上）。真横（左）へは、足元の円が角に当たって進めない
    expect(allowed(TOWN, s.pos.x, s.pos.y)).toBe(true);
    s.goTo({ x: 760, y: 600 });
    run(s, 6);
    expect(Math.hypot(s.pos.x - 760, s.pos.y - 600)).toBeLessThan(DEAD_ZONE + 1);
  });
  it("押し続けても、斜めに壁へ当たったら壁に沿って進む（指の方へ少しでも近づける間は止まらない）", () => {
    const s = new Sim(TOWN);
    s.pos = { x: 1700, y: 157 }; // 裏道（商店の裏・上下の幅 40）
    s.press({ x: 1200, y: 40 }); // 左上の木の方（裏道の外）を押し続ける
    run(s, 2);
    expect(s.pos.x).toBeLessThan(1500);
    expect(allowed(TOWN, s.pos.x, s.pos.y)).toBe(true);
  });
  it("途中で別の場所を押すと、そちらへ行き先が変わる", () => {
    const s = new Sim(TOWN), a = { x: TOWN.spawn.x + 200, y: TOWN.spawn.y }, b = { x: TOWN.spawn.x - 200, y: TOWN.spawn.y };
    s.goTo(a);
    run(s, 0.5);
    s.goTo(b);
    run(s, 4);
    expect(Math.hypot(s.pos.x - b.x, s.pos.y - b.y)).toBeLessThan(DEAD_ZONE + 1);
  });
  it("halt（会話を開くなど）で目的地も消え、再開しても勝手に歩き出さない", () => {
    const s = new Sim(TOWN);
    s.goTo({ x: TOWN.spawn.x + 200, y: TOWN.spawn.y });
    run(s, 0.3);
    s.halt();
    const at = { ...s.pos };
    run(s, 1);
    expect(s.target).toBeNull();
    expect(s.pos).toEqual(at);
  });
});

describe("相手の方を向く（faceToward：会話を始めたとき）", () => {
  it("止まったまま、相手のいる方向へ向きだけ変える", () => {
    const s = new Sim(TOWN);
    const at = { ...s.pos };
    s.faceToward({ x: at.x - 80, y: at.y }); // 左にいる相手
    expect(s.heading).toBe("w");
    expect(s.facing).toBe(-1);
    s.faceToward({ x: at.x + 60, y: at.y - 60 }); // 右上にいる相手
    expect(s.heading).toBe("ne");
    expect(s.facing).toBe(1);
    expect(s.pos).toEqual(at);
    expect(s.moving).toBe(false);
  });
});

describe("歩ける範囲の外をタップしたとき", () => {
  it("近く（200px 以内）に立てる地点があれば、そこを目的地にする", () => {
    const s = new Sim(TOWN), tap = { x: 1500, y: 1180 }; // 店先の床の縁（範囲のすぐ外）
    expect(allowed(TOWN, tap.x, tap.y)).toBe(false);
    s.goTo(tap);
    expect(s.target).not.toBeNull();
    expect(allowed(TOWN, s.target!.x, s.target!.y)).toBe(true);
    expect(Math.hypot(s.target!.x - tap.x, s.target!.y - tap.y)).toBeLessThan(20);
  });
  it("近くに立てる地点が無ければ、タップした地点をそのまま目的地にする（壁まで進んで止まる）", () => {
    const s = new Sim(TOWN), tap = { x: 2900, y: 1300 }; // 右の家並みの奥（いちばん近い石畳まで 400 以上）
    s.goTo(tap);
    expect(s.target).toEqual(tap);
  });
});
