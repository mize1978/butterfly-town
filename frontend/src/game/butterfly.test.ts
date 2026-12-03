import { describe, expect, it } from "vitest";
import { TOWN } from "../test/town";
import { WALK_HEIGHT } from "../core/appearance";
import { butterflyTarget, CALM_SEC, FLIGHT_SEC, flightPose, startFlight, stepFlight, type Flight } from "./butterfly";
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
    expect(run(f, FLIGHT_SEC + 0.1)).toBeNull(); // 飛び終えたら消える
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
    for (let t = 0; t < FLIGHT_SEC + 0.1; t += 1 / 60) s.tick(1 / 60);
    expect(s.butterfly).toBeNull();
  });
});
