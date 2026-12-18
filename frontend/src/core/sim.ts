// 人物の移動状態。入力（押している地点）と時間だけで進み、描画からは読み取るだけにする。
import { restDistance } from "./appearance";
import { classify, type Dir } from "./direction";
import { WALK, type Tuning } from "./motion";
import { clear, findRoute, routeLength } from "./route";
import { allowed, allowedInFront, DEAD_ZONE, MAX_DT, moveAlong, nearestAllowed, WALK_RADIUS, type Point, type Town } from "./world";

const ARRIVE = 0.5; // goTo の目的地に着いたとみなす、止まる線からのゆとり
const STALL = 0.5; // goTo で、目的地へ近づけないまま動き続けてよい秒数
const DETOUR = 2; // 立てない所をクリックしたとき、近くの立てる地点までの道がまっすぐの距離のこの倍より長ければ、回り込まない
const IN_FRONT = 1.25; // 立てない所を押したとき、正面（真下）への道が、いちばん近い地点への道のこの倍までなら、正面を行き先にする
const REPLAN = 0.3; // 長押しの間、道を考え直す間隔（秒）。指の下の地点はカメラにつれて動き続ける
const HOLD_REACH = 1000; // 長押しで道を探す、行き先までの距離の上限（画面に映る範囲より少し広い）
const HOLD_DETOUR = 1.4; // 長押しで、まっすぐの距離のこの倍+60 より長い回り道はしない（押した方へ進むだけにする）

export class Sim {
  pos: Point;
  facing: 1 | -1 = 1;
  target: Point | null = null; // マウスを押している間（または goTo で目的地へ向かう間）だけ値を持つ
  private corners: Point[] = []; // goTo で、目的地までに曲がる地点（近い順）。まっすぐ行けるときは空
  private going = false; // goTo の目的地へ向かっている（着いたら・進めなくなったら止まる）
  private replanIn = 0; // 長押しで、次に道を考え直すまでの秒数
  private closest = Infinity; // goTo で、これまでで最も目的地に近づいた距離
  private stalled = 0; // goTo で、目的地へ近づけていない秒数（縁に沿って行き来しているだけなら止める）
  moving = false;
  blocked = false;
  speed = 0;
  speedRatio = 0; // 最高速度に対する割合（体の上下動の強さに使う）
  gaitDistance = 0; // 歩行コマを決める累積距離
  stillFor = Infinity; // 止まってからの秒数（待機姿勢へのクロスフェードに使う）
  heading: Dir = "e"; // 進む方向（動いている間だけ更新し、止まると最後の方向を保つ）
  private dir: Point = { x: 0, y: 0 }; // 最後に進んだ方向（離した後の減速はこの向きに進む）

  constructor(readonly town: Town, readonly tuning: Tuning = WALK) {
    this.pos = { ...town.spawn };
  }

  // 長押し：指の下の地点へ向かう（毎フレーム呼ばれる）
  press(p: Point) {
    if (!this.target || this.going) { this.corners = []; this.replanIn = 0; }
    this.target = p; this.going = false;
  }
  // 長押しで、まっすぐ行けないときだけ、すぐ脇を通る道（屋台の正面の石畳など）を探す。大きな回り道はせず、押した方へ進む
  private plan(p: Point) {
    this.corners = [];
    if (Math.hypot(p.x - this.pos.x, p.y - this.pos.y) > HOLD_REACH) return;
    const stand = allowed(this.town, p.x, p.y);
    if (stand && clear(this.town, this.pos, p)) return;
    const front = stand ? null : allowedInFront(this.town, p);
    if (front && clear(this.town, this.pos, front)) { this.corners = [front]; return; } // 正面へまっすぐ行ける（道を探すまでもない）
    const reach = (to: Point) => HOLD_DETOUR * Math.hypot(to.x - this.pos.x, to.y - this.pos.y) + 60;
    const { to, route } = this.landing(p, reach);
    if (route && routeLength(this.pos, route) <= reach(to)) this.corners = route;
  }
  // 押した地点に立てなければ、その近くの歩ける地点を行き先にする。屋台の商品のように、正面（真下）の地点への道も同じくらいなら、正面にする
  private landing(p: Point, reach = (_: Point) => Infinity): { to: Point; route: Point[] | null } {
    const near = nearestAllowed(this.town, p) ?? p, route = findRoute(this.town, this.pos, near, reach(near));
    const front = allowed(this.town, p.x, p.y) ? null : allowedInFront(this.town, p), toFront = front && findRoute(this.town, this.pos, front, reach(front));
    if (front && toFront && (!route || routeLength(this.pos, toFront) <= IN_FRONT * routeLength(this.pos, route))) return { to: front, route: toFront };
    return { to: near, route };
  }
  // 目的地を決めて歩く（離しても止まらない）。着く・壁で進めなくなる・別の入力で終わる。
  // 間に屋台・水路・建物があれば、通れる道を探して回る（route.ts）。
  // 歩ける範囲の外を選んだときは、その近くの歩ける地点を目的地にする（近くに無ければ、選んだ地点の方へ壁まで進む）。
  // その地点が水路の向こう岸など、大きく回り込む先なら、回り込まずに選んだ方へ進む
  goTo(p: Point) {
    const { to, route } = this.landing(p);
    const far = !!route && !allowed(this.town, p.x, p.y) && routeLength(this.pos, route) > DETOUR * Math.hypot(to.x - this.pos.x, to.y - this.pos.y) + 100;
    this.target = to;
    this.corners = route && !far ? route.slice(0, -1) : [];
    this.going = true; this.closest = Infinity; this.stalled = 0;
  }
  // 入力を離す。離した後も減速しながら少し進んでから止まる
  release() { this.target = null; this.going = false; this.corners = []; }
  // 止まったまま、p の方へ向き直る（会話を始めたとき相手の方を向く）。歩いていても向きだけ変える
  faceToward(p: Point) {
    const dx = p.x - this.pos.x, dy = p.y - this.pos.y;
    if (Math.hypot(dx, dy) < 1) return;
    this.heading = classify(dx, dy, this.heading);
    if (Math.abs(dx) > 1) this.facing = dx < 0 ? -1 : 1;
  }
  // 減速せずその場で止める（画面の切り替えなど）
  halt() { this.target = null; this.going = false; this.corners = []; this.speed = 0; this.speedRatio = 0; }

  // 最高速度まで accel 秒で加速し、離すと decel 秒で減速して止まる。押している地点の近くでは行き過ぎないよう手前から減速する
  step(dt: number) {
    const t = this.tuning;
    dt = Math.min(Math.max(dt, 0), MAX_DT);
    const max = t.walkSpeed;
    let want = 0, room = Infinity;
    let corner: Point | undefined;
    if (this.target) {
      if (!this.going && (this.replanIn -= dt) <= 0) { this.plan(this.target); this.replanIn = REPLAN; }
      while (this.corners.length && Math.hypot(this.corners[0].x - this.pos.x, this.corners[0].y - this.pos.y) < 1) { this.corners.shift(); this.closest = Infinity; this.stalled = 0; }
      corner = this.corners[0];
      const aim = corner ?? this.target;
      const dx = aim.x - this.pos.x, dy = aim.y - this.pos.y, d = Math.hypot(dx, dy);
      if (Math.abs(dx) > 10) this.facing = dx < 0 ? -1 : 1;
      // 目的地へ向かうとき、減速は止まる線（DEAD_ZONE）へ近づき続けて越えないので、線の 0.5 手前で「着いた」とみなす
      if (corner) { this.dir = { x: dx / d, y: dy / d }; room = d; want = max; } // 曲がり角では減速しない（角を越えない分だけ進む）
      else if (d < DEAD_ZONE || (this.going && d < DEAD_ZONE + ARRIVE)) { this.speed = 0; if (this.going) { this.target = null; this.going = false; } }
      else {
        this.dir = { x: dx / d, y: dy / d };
        room = d - DEAD_ZONE;
        want = t.decel > 0 ? Math.min(max, Math.sqrt(2 * (max / t.decel) * room)) : max;
      }
    }
    if (want > this.speed) this.speed = t.accel > 0 ? Math.min(want, this.speed + (max / t.accel) * dt) : want;
    else this.speed = t.decel > 0 ? Math.max(want, this.speed - (max / t.decel) * dt) : want;
    const dist = Math.min(this.speed * dt, room);
    const next = dist > 0 ? this.slide(dist) : { ...this.pos, moved: 0, blocked: false };
    this.blocked = next.blocked;
    if (this.going && next.blocked && next.moved < 0.01) { this.target = null; this.going = false; } // 目的地へ進めなくなったら止まる
    this.pos = { x: next.x, y: next.y };
    // 目的地へ向かう間、縁に沿って動いてはいても 0.5 秒近づけていなければ止まる（壁の向こうを選んだとき、縁を行き来し続けない）
    if (this.going && this.target) {
      const aim = corner ?? this.target, d = Math.hypot(aim.x - this.pos.x, aim.y - this.pos.y);
      if (d < this.closest - 1) { this.closest = d; this.stalled = 0; }
      else if ((this.stalled += dt) > STALL) { this.target = null; this.going = false; }
    }
    this.moving = next.moved > 0.01;
    this.stillFor = this.moving ? 0 : this.stillFor + dt;
    if (this.moving) this.heading = classify(this.dir.x, this.dir.y, this.heading);
    this.speedRatio = this.moving ? Math.min(1, this.speed / max) : 0;
    // 歩行コマは動いた分だけ進め、止まったら次の接地コマに合わせる（歩き出しはそのコマから続く）
    this.gaitDistance = this.moving ? this.gaitDistance + next.moved : restDistance(this.gaitDistance, t.frameDist);
  }

  // 進む向きへ dist だけ進む。壁に当たったら、残りの距離を進む向きの横・縦の成分（大きい方から）に沿って進み、
  // それでも進めなければ、進む向きを少しずつ傾けて縁に沿う向きを探す。
  // 狭い通りの継ぎ目や斜めの縁に当たっても止まらずに縁に沿って進むため（どの向きにも進めなければ止まる）
  private slide(dist: number) {
    const { x: ux, y: uy } = this.dir;
    const first = moveAlong(this.town, this.pos, ux, uy, dist);
    const left = dist - first.moved;
    if (!first.blocked || left < 0.01) return first;
    const axes: [number, number][] = Math.abs(ux) >= Math.abs(uy) ? [[Math.sign(ux), 0], [0, Math.sign(uy)]] : [[0, Math.sign(uy)], [Math.sign(ux), 0]];
    for (const [ax, ay] of axes) {
      if (!ax && !ay) continue; // 真上・真横に進むときの、成分が0の向き
      if (Math.abs(ax ? ux : uy) < 0.05) continue; // ほとんど進まない向きには沿わない
      const s = moveAlong(this.town, first, ax, ay, left);
      if (s.moved > 0.01) return { x: s.x, y: s.y, moved: first.moved + s.moved, blocked: true };
    }
    // 縦にも横にも進めない（斜めの縁に、ほぼ沿う向きで当たった）ときは、進む向きを少しずつ傾けて縁に沿う向きを探す（傾きの小さい方から）。
    // 左右どちらにも傾けられるときは、目的地の方へ（進む向きの成分が）多く近づく方を選ぶ
    for (const deg of [20, 40, 60, 80]) {
      let best: { s: ReturnType<typeof moveAlong>; gain: number } | null = null;
      for (const sgn of [1, -1]) {
        const a = (sgn * deg * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
        const s = moveAlong(this.town, first, ux * c - uy * sn, ux * sn + uy * c, left);
        const gain = (s.x - first.x) * ux + (s.y - first.y) * uy;
        if (s.moved > 0.01 && gain > 0 && (!best || gain > best.gain)) best = { s, gain };
      }
      if (best) return { x: best.s.x, y: best.s.y, moved: first.moved + best.s.moved, blocked: true };
    }
    // それでも進めないときは、進む向きの真横（左右）へ少し（足元の円の直径まで）ずれれば進む向きが空く側があれば、そちらへ寄る（ずれが小さい方から）。
    // 細い通りの出口の角で、目的地が角の向こうのほぼ真横にあるとき（屋台の間の上の端から右の提灯の下へ、など）。経路は探さず、すぐ横だけを見る
    const side = this.sideStep(first, ux, uy, left);
    if (side) return { x: side.x, y: side.y, moved: first.moved + side.moved, blocked: true };
    // それでも進めないときは、目的地がわずかにずれている側の縦（横）へ寄る（細い通りの角で、目的地がほぼ真横・真上のとき）
    for (const [ax, ay] of axes) {
      if (!ax && !ay) continue;
      const s = moveAlong(this.town, first, ax, ay, left);
      if (s.moved > 0.01) return { x: s.x, y: s.y, moved: first.moved + s.moved, blocked: true };
    }
    return first;
  }

  // 進む向き（ux, uy）の真横へ、2 ずつ足元の円の直径までずらしてみて、そこから進む向きへ進めるか調べる。
  // 空く側（ずれの小さい方）へ dist だけ寄る。どちらも空かなければ null
  private sideStep(from: Point, ux: number, uy: number, dist: number) {
    const reach = WALK_RADIUS * 2;
    let best: { k: number; px: number; py: number } | null = null;
    // 真横は、目的地の向きがわずかに斜めだと壁の方へ少しずつ寄っていく（細い通りの縁で止まる）ので、縦・横にそろえた向きも試す
    const sides: [number, number][] = [];
    for (const sgn of [1, -1]) {
      const px = -uy * sgn, py = ux * sgn;
      sides.push([px, py], Math.abs(px) >= Math.abs(py) ? [Math.sign(px), 0] : [0, Math.sign(py)]);
    }
    for (const [px, py] of sides) {
      for (let k = 2; k <= reach && (!best || k < best.k); k += 2) {
        const s = moveAlong(this.town, from, px, py, k);
        if (s.moved < k - 0.01) break; // 横へも、それ以上ずれられない
        if (!moveAlong(this.town, s, ux, uy, 2).blocked) { best = { k, px, py }; break; }
      }
    }
    if (!best) return null;
    const s = moveAlong(this.town, from, best.px, best.py, Math.min(dist, best.k));
    return s.moved > 0.01 ? s : null;
  }
}
