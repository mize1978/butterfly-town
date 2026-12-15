import { describe, expect, it } from "vitest";
import { TOWN } from "../test/town";
import { WALK_HEIGHT } from "../core/appearance";
import { ARRIVE_SEC, BURST_SEC, butterflyTarget, CALM_SEC, CALM_TINT_MAX, cameraFocus, effectFrame, FLIGHT_SEC, flightPose, FLOCK, startFlight, stepFlight, TINT_MAX, type Flight } from "./butterfly";
import { Session } from "./session";
import type { TimeSlotEvent } from "../api/time-slot";

const ev = (e: Partial<TimeSlotEvent>): TimeSlotEvent => ({ kind: "rumored", actorKey: "player", targetKey: null, factKey: null, ...e });
const A = { key: "a", name: "住民a", pos: { x: 1030, y: 520 } };
const run = (f: Flight, sec: number, dt = 1 / 60) => { let x: Flight | null = f; for (let t = 0; t < sec && x; t += dt) x = stepFlight(x, dt); return x; };

describe("介入で放つ蝶（#65）の行き先", () => {
  it("うわさは、流した相手の住民の頭のあたりへ向かう", () => {
    expect(butterflyTarget(ev({ kind: "rumored", targetKey: "a" }), TOWN, [A])).toEqual({ x: 1030, y: 520 - WALK_HEIGHT });
  });

  it("相手が街の絵にいない（家にいる）ときは、行き先なし（上へ飛んでいく）", () => {
    expect(butterflyTarget(ev({ kind: "rumored", targetKey: "b" }), TOWN, [A])).toBeNull();
  });

  it("集まりの告知は、その場所（広場・店）の立ち位置の真ん中へ向かう", () => {
    const center = (k: string) => {
      const s = TOWN.places[k].stands;
      return { x: s.reduce((n, p) => n + p.x, 0) / s.length, y: s.reduce((n, p) => n + p.y, 0) / s.length - WALK_HEIGHT / 2 };
    };
    expect(butterflyTarget(ev({ kind: "gathering_announced", place: "plaza" }), TOWN, [])).toEqual(center("plaza"));
    expect(butterflyTarget(ev({ kind: "gathering_announced", place: "shop" }), TOWN, [])).toEqual(center("shop"));
  });
});

describe("介入で放つ蝶（#65）の飛び方", () => {
  const from = { x: 600, y: 600 }, to = { x: 1000, y: 330 };

  it("主人公の胸のあたりから飛び立ち、行き先に着いて消える", () => {
    const f = startFlight(from, to, false);
    const p0 = flightPose(f);
    expect(p0.x).toBeCloseTo(from.x, 5);
    expect(p0.y).toBeLessThan(from.y); // 足元より上から
    const end = flightPose(run(f, FLIGHT_SEC - 0.05)!);
    expect(Math.hypot(end.x - to.x, end.y - to.y)).toBeLessThan(30);
    expect(run(f, FLIGHT_SEC + ARRIVE_SEC + 0.1)).toBeNull(); // 届いたときの光（#109）のあと消える
  });

  it("飛んでいる間は羽ばたき、最後は薄くなって消える", () => {
    const f = startFlight(from, to, false);
    const flaps = Array.from({ length: 20 }, (_, i) => flightPose(run(f, i * 0.05)!).flap);
    expect(Math.max(...flaps) - Math.min(...flaps)).toBeGreaterThan(0.5);
    expect(flightPose(run(f, 0.3)!).alpha).toBe(1);
    expect(flightPose(run(f, FLIGHT_SEC - 0.05)!).alpha).toBeLessThan(0.3);
  });

  it("行き先がないときは、上へ飛んで画面の外へ出ていく", () => {
    const f = startFlight(from, null, false);
    const end = flightPose(run(f, FLIGHT_SEC - 0.05)!);
    expect(end.y).toBeLessThan(from.y - 300);
  });

  it("動きを減らす設定では、その場で少し羽を動かして消える（飛んでいかない）", () => {
    const f = startFlight(from, to, true);
    const start = flightPose(f);
    for (let t = 0; t < CALM_SEC - 0.05; t += 0.1) {
      const p = flightPose(run(f, t)!);
      expect(Math.hypot(p.x - start.x, p.y - start.y)).toBeLessThan(8);
    }
    expect(run(f, CALM_SEC + 0.1)).toBeNull();
    expect(CALM_SEC).toBeLessThan(FLIGHT_SEC);
  });
});

describe("街の状態（Session）と蝶", () => {
  it("放つと主人公の位置から飛び始め、時間が進むと飛び終えて消える", () => {
    const s = new Session(TOWN);
    expect(s.butterfly).toBeNull();
    s.releaseButterfly({ x: 1000, y: 330 }, false);
    expect(flightPose(s.butterfly!).x).toBeCloseTo(s.sim.pos.x, 5);
    for (let t = 0; t < FLIGHT_SEC + ARRIVE_SEC + 0.1; t += 1 / 60) s.tick(1 / 60); // 届いたときの光（#109）まで
    expect(s.butterfly).toBeNull();
  });

  it("相手が画面の外なら、カメラが蝶を追って相手まで動き、終わると主人公へ戻る（#109）", () => {
    const s = new Session(TOWN);
    for (let t = 0; t < 2; t += 1 / 60) s.tick(1 / 60); // カメラを主人公に落ち着かせる
    const home = { ...s.view };
    const far = { x: s.sim.pos.x + 1500 < TOWN.size.width ? s.sim.pos.x + 1500 : s.sim.pos.x - 1500, y: s.sim.pos.y };
    s.releaseButterfly(far, false);
    let maxShift = 0;
    for (let t = 0; t < FLIGHT_SEC + ARRIVE_SEC; t += 1 / 60) { s.tick(1 / 60); maxShift = Math.max(maxShift, Math.abs(s.view.x - home.x)); }
    expect(maxShift).toBeGreaterThan(600);
    for (let t = 0; t < 3; t += 1 / 60) s.tick(1 / 60);
    expect(Math.abs(s.view.x - home.x)).toBeLessThan(5);
    expect(Math.abs(s.view.y - home.y)).toBeLessThan(5);
  });

  it("相手が画面の中にいるとき・動きを減らす設定のときは、カメラは主人公から動かない（#109）", () => {
    for (const [reduced, dx] of [[false, 200], [true, 1500]] as const) {
      const s = new Session(TOWN);
      for (let t = 0; t < 2; t += 1 / 60) s.tick(1 / 60);
      const home = { ...s.view };
      const x = s.sim.pos.x + dx < TOWN.size.width ? s.sim.pos.x + dx : s.sim.pos.x - dx;
      s.releaseButterfly({ x, y: s.sim.pos.y - 100 }, reduced);
      for (let t = 0; t < FLIGHT_SEC + ARRIVE_SEC; t += 1 / 60) { s.tick(1 / 60); expect(Math.abs(s.view.x - home.x), `reduced=${reduced}`).toBeLessThan(5); }
    }
  });
});

describe("介入の演出を強める（#109）", () => {
  const from = { x: 600, y: 600 }, to = { x: 1000, y: 330 };
  const at = (f: Flight, sec: number) => effectFrame(run(f, sec)!);
  const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

  it("蝶は群れ（先頭＋6匹）で飛び、1匹ずつ位置がずれている", () => {
    const fr = at(startFlight(from, to, false), 1.0);
    expect(FLOCK).toBe(7);
    expect(fr.flock).toHaveLength(FLOCK);
    expect(fr.flock.every((b) => b.alpha > 0)).toBe(true);
    for (let i = 0; i < fr.flock.length; i++) for (let j = i + 1; j < fr.flock.length; j++) expect(dist(fr.flock[i], fr.flock[j])).toBeGreaterThan(3);
    expect(new Set(fr.flock.map((b) => b.scale.toFixed(2))).size).toBeGreaterThan(1); // 大きさも1匹ずつ違う
  });

  it("群れは全部、飛び終えるころに相手の近くへ着く", () => {
    const fr = at(startFlight(from, to, false), FLIGHT_SEC - 0.02);
    for (const b of fr.flock) expect(dist(b, to)).toBeLessThan(60);
  });

  it("先頭の後ろに光の粒の軌跡が残る", () => {
    const fr = at(startFlight(from, to, false), 1.0);
    expect(fr.sparks.length).toBeGreaterThanOrEqual(5);
    for (const p of fr.sparks) { expect(p.alpha).toBeGreaterThan(0); expect(p.alpha).toBeLessThanOrEqual(1); }
  });

  it("放った直後は、主人公の胸のあたりから光の輪が広がって消える", () => {
    const f = startFlight(from, to, false);
    const ring = (sec: number) => at(f, sec).glows.find((g) => g.ring && dist(g, f.from) < 1);
    expect(ring(0.1)?.alpha).toBeGreaterThan(0);
    expect(ring(0.4)!.r).toBeGreaterThan(ring(0.1)!.r); // 広がる
    expect(ring(BURST_SEC + 0.1)).toBeUndefined();
  });

  it("届いたら、相手のまわりに光の輪が広がり、蝶は四方へ散って消える", () => {
    const f = startFlight(from, to, false);
    const rings = (sec: number) => at(f, sec).glows.filter((g) => g.ring && dist(g, to) < 1);
    expect(rings(FLIGHT_SEC - 0.1)).toHaveLength(0);
    expect(rings(FLIGHT_SEC + 0.3).length).toBeGreaterThanOrEqual(1);
    expect(rings(FLIGHT_SEC + 0.7).length).toBe(2); // 2重
    const spread = (sec: number) => at(f, sec).flock.reduce((n, b) => n + dist(b, to), 0) / FLOCK;
    expect(spread(FLIGHT_SEC + 0.8)).toBeGreaterThan(spread(FLIGHT_SEC + 0.2) + 20);
    expect(Math.max(...at(f, FLIGHT_SEC + ARRIVE_SEC - 0.05).flock.map((b) => b.alpha))).toBeLessThan(0.2);
    expect(run(f, FLIGHT_SEC + ARRIVE_SEC + 0.1)).toBeNull();
  });

  it("相手が街の絵にいないときは、届いたときの光を出さず、飛び終えたら消える", () => {
    const f = startFlight(from, null, false);
    for (let t = 0; t < FLIGHT_SEC - 0.05; t += 0.1) expect(at(f, t).glows.filter((g) => g.ring && dist(g, f.from) > 1)).toHaveLength(0);
    expect(run(f, FLIGHT_SEC + 0.1)).toBeNull();
  });

  it("画面に薄い金色の光が差して消える（最大 0.18。始めと終わりは 0 に近い）", () => {
    const f = startFlight(from, to, false), total = FLIGHT_SEC + ARRIVE_SEC;
    const tints = Array.from({ length: 68 }, (_, i) => at(f, (i * total) / 68).tint);
    expect(Math.max(...tints)).toBeLessThanOrEqual(TINT_MAX);
    expect(Math.max(...tints)).toBeGreaterThan(TINT_MAX * 0.9);
    expect(effectFrame(f).tint).toBeLessThan(0.02);
    expect(at(f, total - 0.03).tint).toBeLessThan(0.02);
    expect(TINT_MAX).toBeLessThanOrEqual(0.18);
  });

  it("カメラの注目点：画面の外の相手なら群れを追って相手へ、画面の中なら主人公のまま", () => {
    const view = { x: 0, y: 0, w: 1375, h: 825 }; // to（1000,330）は中、（2000,600）は外
    const far = startFlight(from, { x: 2000, y: 600 }, false, view);
    expect(dist(cameraFocus(run(far, FLIGHT_SEC + 0.5)!, from), { x: 2000, y: 600 })).toBeLessThan(80);
    const near = startFlight(from, to, false, view);
    for (const t of [0.5, 1.5, FLIGHT_SEC + 0.5]) expect(cameraFocus(run(near, t)!, from)).toEqual(from);
    const none = startFlight(from, null, false, view);
    expect(cameraFocus(run(none, 1.0)!, from)).toEqual(from);
  });

  it("動きを減らす設定では、蝶は1匹で動かず、軌跡・広がる輪は無く、画面の色も薄い", () => {
    const view = { x: 0, y: 0, w: 900, h: 700 };
    const f = startFlight(from, { x: 2000, y: 600 }, true, view);
    let maxTint = 0;
    for (let t = 0; t < CALM_SEC - 0.05; t += 0.1) {
      const fr = at(f, t);
      expect(fr.flock).toHaveLength(1);
      expect(fr.sparks).toHaveLength(0);
      expect(fr.glows.every((g) => !g.ring)).toBe(true);
      maxTint = Math.max(maxTint, fr.tint);
      expect(cameraFocus(run(f, t)!, from)).toEqual(from);
    }
    expect(maxTint).toBeLessThanOrEqual(CALM_TINT_MAX);
    expect(maxTint).toBeGreaterThan(0);
    const g0 = at(f, 0.3).glows, g1 = at(f, 0.9).glows; // 光は灯って消えるだけ（大きさは変わらない）
    expect(g0.map((g) => g.r)).toEqual(g1.map((g) => g.r));
    expect(g0.some((g) => dist(g, { x: 2000, y: 600 }) < 1)).toBe(true); // 相手の位置にも灯る
  });
});
