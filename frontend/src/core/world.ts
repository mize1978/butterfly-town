// 街の地図と通行判定。地図（大きさ・歩ける範囲など）は Rails API（GET /api/v1/town）から受け取る。
// 描画エンジンに依存しないため、node（vitest）で検証できる。判定の規則は描画試作（render-spike）と同じ。
export type Point = { x: number; y: number };
export type Poly = ReadonlyArray<readonly [number, number]>;

export type Box = { x: number; y: number; width: number; height: number };
// 絵がまだ無い場所に描く仮の絵（描くだけで、歩ける範囲には関係しない）。
// building：仮の建物（名前の札つき）、slope：坂道（rect の範囲に、上り坂の向き up へ矢印を描く）、
// lanterns：祭りの提灯の列（from から to へ）、label：場所の名前を地面に書く
export type SlopeUp = "n" | "s" | "e" | "w";
export type Scenery =
  | { kind: "building"; name: string; rect: readonly [number, number, number, number] }
  | { kind: "slope"; name: string; rect: readonly [number, number, number, number]; up: SlopeUp }
  | { kind: "lanterns"; from: readonly [number, number]; to: readonly [number, number] }
  | { kind: "label"; name: string; at: readonly [number, number]; onArt?: boolean }; // onArt：絵の上に札として出す（絵と地図が違う所の案内）

export type Town = {
  id: string;
  name: string;
  size: { width: number; height: number };
  background: string; // 背景画像のキー（= public/art/<background>.png）
  backdrop?: Box; // 背景画像を置く範囲（省略すると街全体）。絵のある広場を、それより大きな街の中に置く
  walkable: Poly; // 歩ける範囲。建物・水路・柵はこの外側にある
  paths?: readonly Poly[]; // walkable につながる、ほかの歩ける範囲（絵の外の通り・裏道など）。どれか1つの中なら歩ける
  foreground: Poly[]; // 人物の手前に重なる植栽・屋根の上の煙突など（多角形の並び）。背景のこの範囲を人物の上に描き直す
  margin?: { top: number }; // 絵の上の端より上に映してよい余白（絵のいちばん上の道に立っても頭まで映すため）。余白には絵の上の端の続き（art/<background>-top.webp）を描く
  spawn: Point; // 街に出たときの足元の位置
  // 住民の場所のうち、街の絵の上にあるもの（#31）。stands は住民の人数分の立ち位置（足元）。どこにいるかは Rails が決める
  places: Record<string, Place>;
  offstage: Record<string, string>; // 住民の場所のうち、街の絵の外にあるもの（家）と、その呼び方
  scenery?: readonly Scenery[];
  // 住民の行動判断が実LLMか（#30）。Rails の ai.decisions が "llm" のときだけ true
  aiDecisions?: boolean;
  // 会話の返事が実LLMか（#32）。Rails の ai.conversation が "llm" のときだけ true
  aiConversation?: boolean;
};
export type Place = { name: string; stands: Point[] };

export const WALK_RADIUS = 12; // 足元の円の半径
export const DEAD_ZONE = 9; // 押している地点にこれより近ければ止まる
export const MAX_DT = 0.05; // 1回の更新で進める時間の上限（タブの切り替えなどで時間が飛んでも壁を越えない）
const SUB_STEP = 2;

// 多角形ごとの外枠（最小・最大の x・y）。外枠の外の点は、多角形の外なので数えずに弾く（#111）。
// 多角形は作ったあと書き換えない前提で、配列ごとに1回だけ計算して覚えておく
const BOXES = new WeakMap<Poly, readonly [number, number, number, number]>();
function bounds(poly: Poly): readonly [number, number, number, number] {
  let b = BOXES.get(poly);
  if (!b) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of poly) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    b = [x0, y0, x1, y1];
    BOXES.set(poly, b);
  }
  return b;
}

export function inside(x: number, y: number, poly: Poly): boolean {
  const [x0, y0, x1, y1] = bounds(poly);
  if (x < x0 || x > x1 || y < y0 || y > y1) return false; // 外枠の外。下の式でも交差が数えられず外になる
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}

// 点が歩ける範囲（walkable か paths のどれか）の中にあるか
export function walkableAt(town: Pick<Town, "walkable" | "paths">, x: number, y: number): boolean {
  return inside(x, y, town.walkable) || (town.paths ?? []).some((p) => inside(x, y, p));
}

// 足元の円（12方向の点）がすべて歩ける範囲に入っていれば立てる（範囲どうしの継ぎ目をまたいでもよい）
export function allowed(town: Pick<Town, "walkable" | "paths">, x: number, y: number, r = WALK_RADIUS): boolean {
  if (!walkableAt(town, x, y)) return false;
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6;
    if (!walkableAt(town, x + Math.cos(a) * r, y + Math.sin(a) * r)) return false;
  }
  return true;
}

// p に立てなければ、p から近い順（max 以内）に立てる地点を探す。見つからなければ null。
// 歩ける範囲の少し外（通りの脇の石畳や植え込み）をタップしたとき、その近くの通りを行き先にするため
export function nearestAllowed(town: Town, p: Point, max = 200, r = WALK_RADIUS): Point | null {
  if (allowed(town, p.x, p.y, r)) return { ...p };
  for (let d = 6; d <= max; d += 6) {
    const n = Math.max(8, Math.ceil((2 * Math.PI * d) / 6));
    let best: Point | null = null;
    for (let i = 0; i < n && !best; i++) {
      const a = (i * 2 * Math.PI) / n, q = { x: p.x + Math.cos(a) * d, y: p.y + Math.sin(a) * d };
      if (allowed(town, q.x, q.y, r)) best = q;
    }
    if (best) return best;
  }
  return null;
}

// p の真下（手前）で、最初に立てる地点（max 以内）。無ければ null。屋台の商品などを押したとき、その正面を行き先にするため
export function allowedInFront(town: Town, p: Point, max = 200): Point | null {
  for (let d = 2; d <= max; d += 2) if (allowed(town, p.x, p.y + d)) {
    const y = p.y + d + 4; // 縁ぎりぎりだと、縁に沿ってまっすぐ歩けないので、少し離す
    return { x: p.x, y: allowed(town, p.x, y) ? y : p.y + d };
  }
  return null;
}

export type Step = Point & { moved: number; blocked: boolean };

// 単位方向（ux, uy）へ dist だけ進む。2座標ずつ判定し、通れない手前で止まる（高速でも境界を飛び越えない）
export function moveAlong(town: Town, p: Point, ux: number, uy: number, dist: number, r = WALK_RADIUS): Step {
  let x = p.x, y = p.y, moved = 0, blocked = false;
  for (let left = dist; left > 0; left -= SUB_STEP) {
    const step = Math.min(SUB_STEP, left), nx = x + ux * step, ny = y + uy * step;
    if (!allowed(town, nx, ny, r)) { blocked = true; break; }
    x = nx; y = ny; moved += step;
  }
  return { x, y, moved, blocked };
}
