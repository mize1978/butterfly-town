// クリックした先までの道を探す（足元の円が通れる所だけを、6 px の格子で A* 探索）。
// まっすぐ行けるならその1点だけ、行けなければ曲がり角の並びを返す。つながっていなければ null
import { allowed, moveAlong, type Point, type Town } from "./world";

const G = 6; // 格子の幅。いちばん細い通路（足元の円の中心が動ける幅 20 ほど）より十分細かくする
const R2 = Math.SQRT2;

// 格子点に立てるか・隣の格子点まで途切れず歩けるか。地図は作ったあと変わらないので、街ごとに1回だけ調べて覚えておく（0＝未調査・1＝通れる・2＝通れない）。
// 隣までの間も 2 px ごとに調べる（通りの継ぎ目の細いくびれは、格子点だけを見ると通れるように見える）
type Grid = { w: number; h: number; open(i: number, j: number): boolean; right(i: number, j: number): boolean; down(i: number, j: number): boolean };
const GRIDS = new WeakMap<Town, Grid>();
function gridOf(town: Town): Grid {
  let g = GRIDS.get(town);
  if (g) return g;
  const w = Math.floor(town.size.width / G) + 1, h = Math.floor(town.size.height / G) + 1;
  const cell = new Uint8Array(w * h), toRight = new Uint8Array(w * h), toDown = new Uint8Array(w * h);
  const open = (i: number, j: number) => i >= 0 && j >= 0 && i < w && j < h && (cell[j * w + i] ||= allowed(town, i * G, j * G) ? 1 : 2) === 1;
  const at = (x: number, y: number) => allowed(town, x, y);
  const right = (i: number, j: number) => open(i, j) && open(i + 1, j) && (toRight[j * w + i] ||= at(i * G + 2, j * G) && at(i * G + 4, j * G) ? 1 : 2) === 1;
  const down = (i: number, j: number) => open(i, j) && open(i, j + 1) && (toDown[j * w + i] ||= at(i * G, j * G + 2) && at(i * G, j * G + 4) ? 1 : 2) === 1;
  GRIDS.set(town, (g = { w, h, open, right, down }));
  return g;
}

// a から b までまっすぐ歩けるか（歩くときと同じ 2 px ごとの判定）
export function clear(town: Town, a: Point, b: Point): boolean {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  return d < 0.01 || !moveAlong(town, a, (b.x - a.x) / d, (b.y - a.y) / d, d).blocked;
}

// 格子点 a から b までまっすぐ歩けるかを、覚えてある格子だけで見る（線が通るマスの四辺が全部通れること。狭い所では控えめに「通れない」とする）
type Cell = readonly [number, number];
function clearOnGrid({ right, down }: Grid, [ai, aj]: Cell, [bi, bj]: Cell): boolean {
  const n = Math.max(Math.abs(bi - ai), Math.abs(bj - aj)) * 2;
  for (let k = 0; k < n; k++) {
    const x = ai + ((bi - ai) * (k + 0.5)) / n, y = aj + ((bj - aj) * (k + 0.5)) / n, i = Math.floor(x), j = Math.floor(y);
    if (aj === bj) { if (!right(i, j)) return false; }
    else if (ai === bi) { if (!down(i, j)) return false; }
    else if (!(right(i, j) && right(i, j + 1) && down(i, j) && down(i + 1, j))) return false;
  }
  return true;
}

export const routeLength = (from: Point, route: readonly Point[]) =>
  route.reduce((s, q, i) => { const p = i ? route[i - 1] : from; return s + Math.hypot(q.x - p.x, q.y - p.y); }, 0);

// max：これより長い道は探さない（長押しの間は何度も探すので、使わない遠回りを調べない）。格子の道は、なめらかにした後より最大で1割ほど長い
export function findRoute(town: Town, from: Point, to: Point, max = Infinity): Point[] | null {
  if (!allowed(town, to.x, to.y)) return null;
  if (clear(town, from, to)) return [{ ...to }];
  const g = gridOf(town), { w, h, open, right, down } = g;
  // 出発点・目的地から、まっすぐ行ける近くの格子点
  const near = (p: Point) => {
    const out: number[] = [], ci = Math.round(p.x / G), cj = Math.round(p.y / G);
    for (let j = cj - 2; j <= cj + 2; j++) for (let i = ci - 2; i <= ci + 2; i++) if (open(i, j) && clear(town, p, { x: i * G, y: j * G })) out.push(j * w + i);
    return out;
  };
  const goals = new Set(near(to)), starts = near(from);
  if (!goals.size || !starts.length) return null;
  const gx = to.x / G, gy = to.y / G;
  const cost = new Float32Array(w * h).fill(Infinity), prev = new Int32Array(w * h).fill(-1), done = new Uint8Array(w * h);
  const heap: { c: number; f: number }[] = []; // f の小さい順に取り出す二分ヒープ
  const push = (c: number, f: number) => {
    let k = heap.push({ c, f }) - 1;
    while (k) { const p = (k - 1) >> 1; if (heap[p].f <= heap[k].f) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let k = 0; ;) {
        const l = 2 * k + 1, r = l + 1; let m = k;
        if (l < heap.length && heap[l].f < heap[m].f) m = l;
        if (r < heap.length && heap[r].f < heap[m].f) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]]; k = m;
      }
    }
    return top.c;
  };
  const visit = (c: number, g: number, p: number) => {
    if (g >= cost[c]) return;
    const f = g + Math.hypot((c % w) - gx, Math.floor(c / w) - gy);
    if (f * G > max * 1.1) return;
    cost[c] = g; prev[c] = p;
    push(c, f);
  };
  for (const c of starts) visit(c, Math.hypot((c % w) - from.x / G, Math.floor(c / w) - from.y / G), -1);
  let end = -1;
  while (heap.length) {
    const c = pop();
    if (done[c]) continue;
    done[c] = 1;
    if (goals.has(c)) { end = c; break; }
    const i = c % w, j = Math.floor(c / w), d = cost[c];
    const e = right(i, j), o = right(i - 1, j), s = down(i, j), n = down(i, j - 1);
    if (e) visit(c + 1, d + 1, c);
    if (o) visit(c - 1, d + 1, c);
    if (s) visit(c + w, d + 1, c);
    if (n) visit(c - w, d + 1, c);
    // 斜めは、間のマスの四辺が全部通れるときだけ（角をかすめない）
    if (e && s && down(i + 1, j) && right(i, j + 1)) visit(c + w + 1, d + R2, c);
    if (e && n && down(i + 1, j - 1) && right(i, j - 1)) visit(c - w + 1, d + R2, c);
    if (o && s && down(i - 1, j) && right(i - 1, j + 1)) visit(c + w - 1, d + R2, c);
    if (o && n && down(i - 1, j - 1) && right(i - 1, j - 1)) visit(c - w - 1, d + R2, c);
  }
  if (end < 0) return null;
  const cells: Cell[] = [];
  for (let c = end; c >= 0; c = prev[c]) cells.push([c % w, Math.floor(c / w)]);
  cells.reverse();
  // 格子の階段を、まっすぐ行ける所まで飛ばしてなめらかにする
  const path: Point[] = [], point = ([i, j]: Cell): Point => ({ x: i * G, y: j * G });
  let k = 0;
  while (k < cells.length - 1 && k < 20 && clear(town, from, point(cells[k + 1]))) k++; // 出発点から（格子の上に無い）
  path.push(point(cells[k]));
  while (k < cells.length - 1) {
    let m = k + 1;
    while (m + 1 < cells.length && clearOnGrid(g, cells[k], cells[m + 1])) m++;
    path.push(point(cells[(k = m)]));
  }
  // 最後の曲がり角を通らずに目的地へ行けるなら省く
  while (path.length > 1 && clear(town, path[path.length - 2], to)) path.pop();
  path.push({ ...to });
  return path;
}
