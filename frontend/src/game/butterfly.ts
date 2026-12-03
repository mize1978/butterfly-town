// 特殊介入（蝶を放つ・#65）の演出。介入が Rails で確定したら、主人公の胸のあたりから蝶が1匹飛び立ち、
// 介入の相手（うわさを流した住民・集まりの場所）へ向かって、着いたら消える。相手が街の絵にいなければ上へ飛んでいく。
// 動きを減らす設定（prefers-reduced-motion）では飛ばず、その場で少し羽を動かして消える。
// ここは位置・羽の開き・濃さを時間から決めるだけ（描くのは render/PhaserTown.ts）。介入の記録は Rails の出来事（#33）
import type { TimeSlotEvent } from "../api/time-slot";
import { WALK_HEIGHT } from "../core/appearance";
import type { Point, Town } from "../core/world";
import type { PlacedResident } from "./residents";

export const FLIGHT_SEC = 2.2; // 飛んで着くまで
export const CALM_SEC = 1.2; // 動きを減らす設定で、その場に出ている時間
const FLAP_HZ = 6; // 羽ばたきの速さ（1秒に何回）
const CALM_FLAP_HZ = 1.5;
const LIFT = WALK_HEIGHT * 0.6; // 足元からどれだけ上で飛び立つか（胸のあたり）
const ARC = 120; // 行き先へ向かう弧のふくらみ（上へ）
const AWAY = { x: 160, y: -520 }; // 行き先がないとき：右上へ、画面の外まで

export type Flight = { from: Point; to: Point; t: number; reduced: boolean };
export type FlightPose = { x: number; y: number; alpha: number; flap: number; angle: number }; // flap：羽の開き（0 閉じ〜1 全開）、angle：進む向き（ラジアン）

// 蝶の行き先。うわさ＝流した相手の頭のあたり（街の絵にいなければ null）、集まりの告知＝その場所の立ち位置の真ん中
export function butterflyTarget(e: TimeSlotEvent, town: Town, residents: readonly PlacedResident[]): Point | null {
  if (e.kind === "rumored") {
    const r = residents.find((x) => x.key === e.targetKey);
    return r ? { x: r.pos.x, y: r.pos.y - WALK_HEIGHT } : null;
  }
  if (e.kind === "gathering_announced" && e.place && town.places[e.place]) {
    const s = town.places[e.place].stands;
    return { x: s.reduce((n, p) => n + p.x, 0) / s.length, y: s.reduce((n, p) => n + p.y, 0) / s.length - WALK_HEIGHT / 2 };
  }
  return null;
}

// player：主人公の足元
export function startFlight(player: Point, to: Point | null, reduced: boolean): Flight {
  const from = { x: player.x, y: player.y - LIFT };
  return { from, to: to ?? { x: from.x + AWAY.x, y: from.y + AWAY.y }, t: 0, reduced };
}

// 時間を進める。飛び終えたら null
export function stepFlight(f: Flight, dt: number): Flight | null {
  const t = f.t + dt;
  return t >= (f.reduced ? CALM_SEC : FLIGHT_SEC) ? null : { ...f, t };
}

const ease = (u: number) => u * u * (3 - 2 * u);

export function flightPose(f: Flight): FlightPose {
  if (f.reduced) {
    const u = f.t / CALM_SEC;
    return {
      x: f.from.x, y: f.from.y,
      alpha: Math.min(1, u * 5, (1 - u) * 3),
      flap: 0.8 + 0.2 * Math.cos(2 * Math.PI * CALM_FLAP_HZ * f.t),
      angle: -Math.PI / 2 // 上向きのまま
    };
  }
  const u = f.t / FLIGHT_SEC, e = ease(u);
  // 弧（2次ベジェ）：中ほどの制御点を上へ持ち上げる。横に小さく揺れながら進む（両端では揺れない）
  const c = { x: (f.from.x + f.to.x) / 2, y: Math.min(f.from.y, f.to.y) - ARC };
  const at = (k: number) => ({
    x: (1 - k) ** 2 * f.from.x + 2 * (1 - k) * k * c.x + k ** 2 * f.to.x,
    y: (1 - k) ** 2 * f.from.y + 2 * (1 - k) * k * c.y + k ** 2 * f.to.y
  });
  const p = at(e), q = at(Math.min(1, e + 0.01));
  const wobble = Math.sin(2 * Math.PI * 1.3 * f.t) * 8 * Math.sin(Math.PI * u);
  return {
    x: p.x, y: p.y + wobble,
    alpha: u < 0.75 ? 1 : Math.max(0, (1 - u) / 0.25),
    flap: (1 + Math.cos(2 * Math.PI * FLAP_HZ * f.t)) / 2,
    angle: Math.atan2(q.y - p.y, q.x - p.x)
  };
}
