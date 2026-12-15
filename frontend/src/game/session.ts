// 街の中の状態の正本（人物の移動・カメラ・近くにいる住民やスクーター修理・依頼の進み具合）。描画側（Phaser）は毎フレームここを進めて読むだけにする。
// 状態は役割ごとに分けて持つ（#45）：歩行＝Sim（core/sim.ts）、選択＝Selection（selection.ts）、依頼＝ErrandState（errand-state.ts）。
// Session はそれらをまとめ、入力の受け付け・カメラ・変化の知らせ（subscribe）を受け持つ
import { follow, VIEW_SIZE, viewTarget, type View, type ViewSize } from "../core/camera";
import { WALK } from "../core/motion";
import { Sim } from "../core/sim";
import { walkerActors, type Actor } from "../core/walker";
import type { Point, Town } from "../core/world";
import { BENCH, isResidentSpot, partSpot, partsInTown, residentSpotId, SHOP, type Outcome, type Repair, type ResidentSpotId, type Spot, type SpotId } from "./errand";
import { ErrandState } from "./errand-state";
import { inReach, Selection } from "./selection";
import type { PlacedResident } from "./residents";
import { hitsResident, hitsTag, type Rect } from "./sample-resident";
import { cameraFocus, startFlight, stepFlight, type Flight } from "./butterfly";
import { npcSpot, type TalkingNpc } from "./fixed-npcs";

// 描いている名札の範囲（論理座標）。タップで選ぶ当たり判定に足す
export type Tags = Partial<Record<SpotId, Rect>>;

// 会話やメニューを閉じた直後に、入力を受け付けない時間（秒）。閉じるボタンの連打・ダブルタップの2回目が街に届いても歩き出さない
export const RESUME_GUARD = 0.35;

export class Session {
  readonly sim: Sim;
  view: View; // いま映している範囲（描画とポインターの座標変換が毎フレーム読む）
  private size: ViewSize = VIEW_SIZE; // 映す大きさ（PC は 1375×825。スマホは画面の形に合わせて変える）
  private paused = false;
  private readonly selection = new Selection(); // 選んでいる場所と、話せる距離にいる場所
  private readonly errand = new ErrandState(); // スクーター修理の依頼と修理の進み具合（保存しない）
  private sinceResume = Infinity; // 閉じてからの時間（秒）
  private walked = false; // 一度でも歩いたか（スマホの移動の説明を消す条件）
  private heading: SpotId | null = null; // 遠くでタップして向かっている場所。話せる距離に入ったら止まる
  private prefer: SpotId | null = null; // タップして向かった場所。着いた後も、自分で歩き直すまでは話す相手にする
  private listeners = new Set<() => void>();

  private residentList: readonly PlacedResident[]; // 街の絵の上にいる住民（Rails が確定した場所に置いたもの・#31）
  butterfly: Flight | null = null; // 介入で放った蝶（#65）。飛んでいる間だけ
  hudBottom = 0; // スマホで街の絵に重ねた情報欄の下端（画面の CSS px・ページの上から）。PC は 0（重ねていない）。名札を隠さないために使う（#70）

  // npcs：決まった場所に立つ固定NPC（#107）。本編の街だけが渡す（体験見本には出さない）。AI 住民とは別で、setResidents でも変わらない
  constructor(readonly town: Town, residents: readonly PlacedResident[] = [], readonly npcs: readonly TalkingNpc[] = []) {
    this.residentList = residents;
    this.sim = new Sim(town, WALK);
    this.view = viewTarget(town, this.sim.pos);
    this.selection.updateNear(this.sim.pos, this.spots());
  }

  // 映す大きさを変える（スマホの縦横の切り替えなど）。人物を中心にすぐ映し直す（ゆっくり追わない）
  setViewSize(size: ViewSize) {
    if (size.w === this.size.w && size.h === this.size.h) return;
    this.size = size;
    this.view = viewTarget(this.town, this.sim.pos, size);
  }

  // メニューや会話を開いている間は止める。人物はその場で止まり（位置はそのまま）、押しても歩かない。
  // 閉じたら同じ位置・同じカメラから続ける（作り直さない）
  pause() { this.paused = true; this.heading = null; this.sim.halt(); }
  resume() { if (this.paused) this.sinceResume = 0; this.paused = false; }
  // いま歩く・選ぶ入力を受け付けるか（止めている間と、閉じた直後は受け付けない）
  private get accepting() { return !this.paused && this.sinceResume >= RESUME_GUARD; }
  get isPaused() { return this.paused; } // 会話や説明を開いている間（描く側が頭上の表示を隠すのに使う）

  // 押している地点を伝える。止めている間は受け付けない
  // 地面を押したら住民の選択は外す
  press(p: Point) {
    if (!this.accepting) return;
    this.sim.press(p);
    this.heading = this.prefer = null;
    this.setSelected(null);
  }
  release() { this.sim.release(); }
  // 目的地を決めて歩く（タップした場所まで歩いて止まる）。止めている間は受け付けない
  goTo(p: Point) {
    if (!this.accepting) return;
    this.sim.goTo(p);
    this.heading = this.prefer = null;
    this.setSelected(null);
  }

  // 近くでタップした場所の会話・発見の画面を開く窓口（画面側が設定する）
  onOpen: ((id: SpotId) => void) | null = null;

  // 住民・スクーター修理・部品へのタップ（PC のクリックも同じ）。体（絵）か名札（tags：描いている名札の範囲）に当たったら、歩き出さずに true を返す。
  // 話せる（調べられる）距離にいれば、その場で会話・発見の画面を開く（onOpen）。遠ければ選んで（「近づくと話せます」の案内に使う）、
  // 話せる距離まで歩いて止まる（店の前の石畳は店の当たり範囲なので、タップしても歩かず近づけなかった）。着いても勝手には開かない。
  // 外れたら何もしない（false：地面への移動になる）。部品は置かれている間だけ当たる
  tapSpot(p: Point, tags: Tags = {}): boolean {
    if (this.paused) return false;
    if (!this.accepting) return true; // 閉じた直後のタップは、住民などを開き直さず、地面への移動にもしない（受け流す）
    const hit = this.spots().find((s) => (isResidentSpot(s.id) ? hitsResident(s, p, tags[s.id]) : hitsSpot(s, p, tags[s.id])));
    if (!hit) return false;
    // 一番近い場所でなくても、タップした場所の話せる（調べられる）距離にいれば開く（店先に住民が立っていても店を開ける）
    if (inReach(this.sim.pos, hit)) { this.setSelected(null); this.onOpen?.(hit.id); }
    else { this.setSelected(hit.id); this.heading = this.prefer = hit.id; this.sim.goTo(hit.pos); }
    return true;
  }
  clearSelection() { this.setSelected(null); }
  get selectedSpot() { return this.selection.selected; }
  get hasWalked() { return this.walked; }
  private setSelected(v: SpotId | null) { if (this.selection.select(v)) this.notify(); }
  private notify() { this.listeners.forEach((fn) => fn()); }

  // 街の住民（#31）。時間帯を進めて Rails の場所が変わったら、置き直した住民を受け取る（歩く演出はしない）。
  // いなくなった住民の選択は外し、話せる相手を測り直す
  get residents() { return this.residentList; }
  residentOf(id: ResidentSpotId): PlacedResident | null { return this.residentList.find((r) => residentSpotId(r.key) === id) ?? null; }
  setResidents(residents: readonly PlacedResident[]) {
    this.residentList = residents;
    this.selection.prune(this.spots());
    this.notify();
    this.updateNear();
  }

  // 近づいて使える場所（いま街にあるもの）。住民は街の絵の上にいる間、スクーター修理の店先と店の左の作業台はいつも、部品は依頼を受けて拾うまでの間だけ。
  // 住民の当たり範囲は体の箱（hitsResident）なので、hit は使わない
  spots(): Spot[] {
    const rs: Spot[] = this.residentList.map((r) => ({ id: residentSpotId(r.key), name: r.name, pos: r.pos, hit: { x: 0, y: 0, w: 0, h: 0 } }));
    return [...rs, ...this.npcs.map(npcSpot), SHOP, BENCH, ...partsInTown(this.errand.repair).map(partSpot)];
  }

  // 話せる（調べられる）距離にいる場所。変わったときだけ subscribe の相手に知らせる（React の useSyncExternalStore 用）
  get nearSpot() { return this.selection.near; }
  get nearResident() { const near = this.selection.near; return !!near && isResidentSpot(near); }
  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; };
  private updateNear() { if (this.selection.updateNear(this.sim.pos, this.spots(), this.prefer)) this.notify(); }

  // スクーター修理の依頼と修理。errand.ts の操作（accept・collect・place など）を渡して進める。
  // 合わない操作は状態を変えず、理由の文を返す。保存はしない
  get repair() { return this.errand.repair; }
  act(op: (r: Repair) => Outcome): Outcome {
    const out = this.errand.act(op);
    if (!out.ok) return out;
    this.selection.prune(this.spots()); // 拾って街から消えた部品の選択は外す
    this.notify();
    this.updateNear(); // 部品が置かれた・なくなったので、近くにいる場所を測り直す
    return out;
  }

  // 介入が確定したら蝶を放つ（#65）。to：行き先（null なら上へ飛んでいく）。reduced：動きを減らす設定
  releaseButterfly(to: Point | null, reduced: boolean) { this.butterfly = startFlight(this.sim.pos, to, reduced, this.view); }

  tick(dt: number) {
    // 止めている間も時間は進める（入力が無いので動かず、待機姿勢へ移る）
    this.sim.step(dt);
    this.stopOnArrival();
    if (this.butterfly) this.butterfly = stepFlight(this.butterfly, dt);
    if (!this.paused) this.sinceResume += dt;
    this.view = follow(this.town, this.view, this.butterfly ? cameraFocus(this.butterfly, this.sim.pos) : this.sim.pos, dt, this.size); // 介入の蝶が画面の外の相手へ向かう間は、カメラが追う（#109）
    if (!this.walked && this.sim.moving) { this.walked = true; this.notify(); }
    this.updateNear();
  }

  // 向かっている場所の話せる距離に入ったら止まる（相手に重ならない）。街から消えた場所なら向かうのをやめる
  private stopOnArrival() {
    if (!this.heading) return;
    const spot = this.spots().find((s) => s.id === this.heading);
    if (!spot) { this.heading = null; this.sim.halt(); return; }
    if (inReach(this.sim.pos, spot)) { this.heading = null; this.sim.halt(); this.sim.faceToward(spot.pos); }
    else if (!this.sim.target) this.heading = null; // 途中で止まった（行けない所に当たった）
  }

  // 描くもの（奥から手前の順）
  actors(): Actor[] { return walkerActors(this.sim, this.sim.tuning); }
}

function hitsSpot(s: Spot, p: Point, tag?: Rect): boolean {
  const h = s.hit, x = p.x - s.pos.x, y = p.y - s.pos.y;
  return (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) || hitsTag(p, tag);
}
