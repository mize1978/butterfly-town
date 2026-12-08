// 街の中の「選択」の状態（#45 で Session から分けた）：タップして選んでいる場所と、話せる（調べられる）距離にいる場所。
// 変わったかどうかを返すだけで、知らせる（notify）のは Session
import type { Point } from "../core/world";
import type { Spot, SpotId } from "./errand";
import { TALK_RANGE } from "./sample-resident";

// その場所の話せる（調べられる）距離にいるか
export function inReach(p: Point, s: Spot): boolean {
  return Math.hypot(p.x - s.pos.x, p.y - s.pos.y) <= (s.range ?? TALK_RANGE);
}

// 話せる（調べられる）距離にいる場所。複数なら一番近いところ。届かなければ null
export function nearestSpot(p: Point, spots: readonly Spot[]): SpotId | null {
  let best: SpotId | null = null, bestD = Infinity;
  for (const s of spots) {
    const d = Math.hypot(p.x - s.pos.x, p.y - s.pos.y);
    if (inReach(p, s) && d < bestD) { best = s.id; bestD = d; }
  }
  return best;
}

export class Selection {
  private sel: SpotId | null = null; // タップして選んでいる場所（スマホで「話す」「調べる」を出す条件）
  private nearId: SpotId | null = null; // 話せる（調べられる）距離にいる場所

  get selected() { return this.sel; }
  get near() { return this.nearId; }

  // 選ぶ（null で外す）。変わったら true
  select(v: SpotId | null): boolean {
    if (v === this.sel) return false;
    this.sel = v;
    return true;
  }

  // 街から無くなった場所（いなくなった住民・拾った部品）の選択を外す
  prune(spots: readonly Spot[]) {
    if (this.sel && !spots.some((s) => s.id === this.sel)) this.sel = null;
  }

  // 近くの場所を測り直す。変わったら true。選んだ場所の話せる距離を離れたら（なくなったら）選択も外す。
  // prefer：タップして向かった場所。その話せる距離にいる間は、一番近くなくてもその場所を話す相手にする
  updateNear(p: Point, spots: readonly Spot[], prefer: SpotId | null = null): boolean {
    const preferred = prefer ? spots.find((s) => s.id === prefer) : undefined;
    const near = preferred && inReach(p, preferred) ? preferred.id : nearestSpot(p, spots);
    if (near === this.nearId) return false;
    if (this.sel && this.sel !== near) this.sel = null;
    this.nearId = near;
    return true;
  }
}
