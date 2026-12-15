// 特殊介入（蝶を放つ・#65）の演出。介入が Rails で確定したら、主人公の胸のあたりから蝶が飛び立ち、
// 介入の相手（うわさを流した住民・集まりの場所）へ向かって、着いたら消える。相手が街の絵にいなければ上へ飛んでいく。
// 動きを減らす設定（prefers-reduced-motion）では飛ばず、その場で少し羽を動かして消える。
// #109（2026-12-15・発表の見せ場）：群れ（先頭＋6匹）・光の軌跡・放つ光と届いたときの光の輪・画面に差す金色の光・
// 相手が画面の外のときだけカメラが追う、を足した（effectFrame・cameraFocus）。ぼかし・弾み・揺れは使わない
// ここは位置・羽の開き・濃さを時間から決めるだけ（描くのは render/PhaserTown.ts）。介入の記録は Rails の出来事（#33）
import type { TimeSlotEvent } from "../api/time-slot";
import { WALK_HEIGHT } from "../core/appearance";
import type { View } from "../core/camera";
import type { Point, Town } from "../core/world";
import type { PlacedResident } from "./residents";

export const FLIGHT_SEC = 2.2; // 飛んで着くまで
export const CALM_SEC = 1.2; // 動きを減らす設定で、その場に出ている時間
const FLAP_HZ = 6; // 羽ばたきの速さ（1秒に何回）
const CALM_FLAP_HZ = 1.5;
const LIFT = WALK_HEIGHT * 0.6; // 足元からどれだけ上で飛び立つか（胸のあたり）
const ARC = 120; // 行き先へ向かう弧のふくらみ（上へ）
const AWAY = { x: 160, y: -520 }; // 行き先がないとき：右上へ、画面の外まで

export const ARRIVE_SEC = 1.2; // 届いてから、光の輪が広がり群れが散って消えるまで（#109）
export const BURST_SEC = 0.6; // 放つときの光の輪
export const FLOCK = 7; // 群れの数（先頭＋6匹）
export const TINT_MAX = 0.18; // 画面に差す金色の光の濃さの上限
export const CALM_TINT_MAX = 0.08; // 動きを減らす設定のとき
const TRAIL_SEC = 0.8; // 光の粒が消えるまで
const TRAIL_STEP = 0.05; // 光の粒の間隔（秒）
const SCATTER = 140; // 届いたあと散る距離
const LAND = 45; // 着いたとき、相手のまわりに散らばる半径

// landed：相手がいる（届いたときの光を出す）。pan：相手が放った時の画面の外にいて、カメラが追う
export type Flight = { from: Point; to: Point; t: number; reduced: boolean; landed?: boolean; pan?: boolean };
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

// player：主人公の足元。view：放った時に映している範囲（相手がこの外ならカメラが追う）
export function startFlight(player: Point, to: Point | null, reduced: boolean, view?: View): Flight {
  const from = { x: player.x, y: player.y - LIFT };
  const pan = !reduced && !!to && !!view && (to.x < view.x || to.x > view.x + view.w || to.y < view.y || to.y > view.y + view.h);
  return { from, to: to ?? { x: from.x + AWAY.x, y: from.y + AWAY.y }, t: 0, reduced, landed: !!to, pan };
}

const total = (f: Flight) => (f.reduced ? CALM_SEC : FLIGHT_SEC + (f.landed ? ARRIVE_SEC : 0));

// 時間を進める。演出が終わったら null
export function stepFlight(f: Flight, dt: number): Flight | null {
  const t = f.t + dt;
  return t >= total(f) ? null : { ...f, t };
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

// ---- #109：群れ・光・画面の色・カメラ ----
export type Bird = FlightPose & { scale: number; tone: number }; // scale：大きさ、tone：色の濃さ（0 明るい〜1 濃い）
export type Spark = { x: number; y: number; r: number; alpha: number };
export type Glow = { x: number; y: number; r: number; alpha: number; ring: boolean }; // ring：広がる輪（false は灯る光）
export type EffectFrame = { flock: Bird[]; sparks: Spark[]; glows: Glow[]; tint: number };

// 群れの1匹ずつの違い（先頭が 0）。delay：飛び立つ遅れ、side：横へのずれ、arc：弧の高さの倍率、land：着いたときの散らばり
const BIRDS = [
  { delay: 0, side: 0, arc: 1, scale: 1, tone: 0, phase: 0 },
  { delay: 0.06, side: -70, arc: 0.85, scale: 0.72, tone: 0.6, phase: 1.1 },
  { delay: 0.12, side: 64, arc: 1.15, scale: 0.84, tone: 0.3, phase: 2.3 },
  { delay: 0.18, side: -40, arc: 1.3, scale: 0.6, tone: 0.9, phase: 3.1 },
  { delay: 0.24, side: 90, arc: 0.75, scale: 0.78, tone: 0.45, phase: 4.2 },
  { delay: 0.3, side: -95, arc: 1.05, scale: 0.66, tone: 0.75, phase: 5.0 },
  { delay: 0.36, side: 36, arc: 0.95, scale: 0.9, tone: 0.15, phase: 5.9 }
] as const;
export const FLOCK_TONES: readonly number[] = BIRDS.map((b) => b.tone); // 描く側が、1匹ずつの色を先に作るため
const easeOut = (u: number) => 1 - (1 - u) * (1 - u);
const clamp01 = (u: number) => Math.min(1, Math.max(0, u));

// 群れの1匹の位置（飛んでいる間）。u：その1匹の進み具合 0〜1
function birdOnPath(f: Flight, b: (typeof BIRDS)[number], u: number, t: number): Point & { angle: number } {
  const e = ease(u), lift = ARC * b.arc;
  // 着く所は1匹ずつ相手のまわりにずらす（全部が1点に集まって塊に見えないように）。先頭は相手そのもの
  const i = BIRDS.indexOf(b), d = 2 * Math.PI * (i / FLOCK) + 0.3, r = i === 0 ? 0 : LAND;
  const to = { x: f.to.x + Math.cos(d) * r, y: f.to.y + Math.sin(d) * r * 0.6 };
  const c = { x: (f.from.x + to.x) / 2, y: Math.min(f.from.y, to.y) - lift };
  const at = (k: number) => ({
    x: (1 - k) ** 2 * f.from.x + 2 * (1 - k) * k * c.x + k ** 2 * to.x,
    y: (1 - k) ** 2 * f.from.y + 2 * (1 - k) * k * c.y + k ** 2 * to.y
  });
  const p = at(e), q = at(Math.min(1, e + 0.01));
  const len = Math.hypot(q.x - p.x, q.y - p.y) || 1, nx = -(q.y - p.y) / len, ny = (q.x - p.x) / len; // 進む向きに直角
  const side = b.side * Math.sin(Math.PI * u) + Math.sin(2 * Math.PI * 1.3 * t + b.phase) * 8 * Math.sin(Math.PI * u);
  return { x: p.x + nx * side, y: p.y + ny * side, angle: Math.atan2(q.y - p.y, q.x - p.x) };
}

function bird(f: Flight, i: number): Bird {
  const b = BIRDS[i], flap = (1 + Math.cos(2 * Math.PI * FLAP_HZ * f.t + b.phase)) / 2;
  if (f.t >= FLIGHT_SEC) { // 届いたあと：相手から四方へ散って、少し上へ流れながら消える
    const a = clamp01((f.t - FLIGHT_SEC) / ARRIVE_SEC), d = 2 * Math.PI * (i / FLOCK) + 0.3;
    const r = (i === 0 ? 0 : LAND) + SCATTER * easeOut(a);
    return { x: f.to.x + Math.cos(d) * r, y: f.to.y + Math.sin(d) * r * 0.6 - 40 * a, alpha: 1 - a, flap, angle: d, scale: b.scale, tone: b.tone };
  }
  const u = clamp01((f.t - b.delay) / (FLIGHT_SEC - b.delay));
  const p = birdOnPath(f, b, u, f.t);
  const alpha = f.t < b.delay ? 0 : f.landed ? 1 : u < 0.75 ? 1 : Math.max(0, (1 - u) / 0.25); // 相手がいないときは、今までどおり薄くなって消える
  return { x: p.x, y: p.y, alpha, flap, angle: p.angle, scale: b.scale, tone: b.tone };
}

// 演出の1コマ分。描くのは render/PhaserTown.ts
export function effectFrame(f: Flight): EffectFrame {
  if (f.reduced) {
    const u = f.t / CALM_SEC, env = Math.max(0, Math.min(1, u * 5, (1 - u) * 3));
    const glows: Glow[] = [{ x: f.from.x, y: f.from.y, r: 70, alpha: 0.7 * env, ring: false }];
    if (f.landed) glows.push({ x: f.to.x, y: f.to.y, r: 70, alpha: 0.7 * env, ring: false });
    return { flock: [{ ...flightPose(f), scale: 1, tone: 0 }], sparks: [], glows, tint: CALM_TINT_MAX * Math.max(0, Math.min(1, f.t / 0.3, (CALM_SEC - f.t) / 0.5)) };
  }
  const flock = BIRDS.map((_, i) => bird(f, i));
  // 光の粒：先頭が少し前にいた位置に残り、時間とともに小さく薄くなる
  const sparks: Spark[] = [];
  for (let k = 1; k * TRAIL_STEP <= TRAIL_SEC; k++) {
    const ts = f.t - k * TRAIL_STEP;
    if (ts < 0) break;
    if (ts > FLIGHT_SEC) continue;
    const age = f.t - ts, fade = 1 - age / TRAIL_SEC;
    if (fade <= 0) continue;
    const p = birdOnPath(f, BIRDS[0], clamp01(ts / FLIGHT_SEC), ts);
    sparks.push({ x: p.x + Math.sin(ts * 37) * 6, y: p.y + Math.cos(ts * 23) * 6 + 10 * (1 - fade), r: 2 + 6 * fade, alpha: 0.9 * fade });
  }
  const glows: Glow[] = [];
  if (f.t < BURST_SEC) { // 放つ光
    const a = f.t / BURST_SEC;
    glows.push({ x: f.from.x, y: f.from.y, r: 60, alpha: 0.5 * (1 - a), ring: false }, { x: f.from.x, y: f.from.y, r: 20 + 110 * easeOut(a), alpha: 0.9 * (1 - a), ring: true });
  }
  if (f.landed && f.t >= FLIGHT_SEC) { // 届いたときの光の輪（2重）
    const a = clamp01((f.t - FLIGHT_SEC) / ARRIVE_SEC);
    glows.push({ x: f.to.x, y: f.to.y, r: 90, alpha: 0.6 * (1 - a), ring: false }, { x: f.to.x, y: f.to.y, r: 30 + 170 * easeOut(a), alpha: 0.9 * (1 - a), ring: true });
    if (a >= 0.25) { const a2 = (a - 0.25) / 0.75; glows.push({ x: f.to.x, y: f.to.y, r: 30 + 140 * easeOut(a2), alpha: 0.8 * (1 - a2), ring: true }); }
  }
  const T = total(f);
  return { flock, sparks, glows, tint: TINT_MAX * Math.max(0, Math.min(1, f.t / 0.35, (T - f.t) / 0.9)) };
}

// カメラが映す中心。相手が画面の外のときだけ、群れを追って相手へ寄せる（終わると主人公へ戻る）
export function cameraFocus(f: Flight, player: Point): Point {
  if (!f.pan) return player;
  const w = ease(clamp01(f.t / FLIGHT_SEC));
  return { x: player.x + (f.to.x - player.x) * w, y: player.y + (f.to.y - player.y) * w };
}
