// Rails API から街の地図を受け取る。形が想定と違えば、描画を始める前に失敗として扱う
import { allowed, inside, walkableAt, type Box, type Place, type Poly, type Scenery, type Town } from "../core/world";

export class TownLoadError extends Error {}

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function polygon(v: unknown, name: string): Poly {
  if (!Array.isArray(v) || v.length < 3 || !v.every((p) => Array.isArray(p) && p.length === 2 && isNum(p[0]) && isNum(p[1]))) {
    throw new TownLoadError(`街の地図の ${name} が3点以上の座標の並びになっていません`);
  }
  return v as unknown as Poly;
}

// 住民の場所ごとの立ち位置（#31）。立ち位置は歩ける範囲の中（足元の円まで入る）でなければ失敗にする
function places(v: unknown, area: Pick<Town, "walkable" | "paths">): Record<string, Place> {
  if (!isObj(v)) throw new TownLoadError("街の地図の places がオブジェクトではありません");
  const out: Record<string, Place> = {};
  for (const [key, p] of Object.entries(v)) {
    if (!isObj(p) || typeof p.name !== "string" || !Array.isArray(p.stands) || !p.stands.every((s) => isObj(s) && isNum(s.x) && isNum(s.y))) {
      throw new TownLoadError(`街の地図の places.${key} が正しくありません`);
    }
    const stands = (p.stands as { x: number; y: number }[]).map(({ x, y }) => ({ x, y }));
    if (!stands.every((s) => allowed(area, s.x, s.y))) throw new TownLoadError(`街の地図の places.${key} の立ち位置が歩ける範囲の外にあります`);
    out[key] = { name: p.name, stands };
  }
  return out;
}

function offstage(v: unknown): Record<string, string> {
  if (!isObj(v) || !Object.values(v).every((s) => typeof s === "string")) throw new TownLoadError("街の地図の offstage が正しくありません");
  return { ...(v as Record<string, string>) };
}

const pair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && isNum(v[0]) && isNum(v[1]);

// 絵の上の余白（省略すると無し）
function topMargin(v: unknown): { top: number } {
  if (!isObj(v) || !isNum(v.top) || v.top < 0) throw new TownLoadError("街の地図の margin が正しくありません");
  return { top: v.top };
}

// 背景画像を置く範囲（省略すると街全体）
function backdrop(v: unknown, size: { width: number; height: number }): Box {
  if (v === undefined) return { x: 0, y: 0, width: size.width, height: size.height };
  if (!isObj(v) || !isNum(v.x) || !isNum(v.y) || !isNum(v.width) || !isNum(v.height) || v.width <= 0 || v.height <= 0) {
    throw new TownLoadError("街の地図の backdrop が正しくありません");
  }
  return { x: v.x, y: v.y, width: v.width, height: v.height };
}

// 仮の絵。形の分からないものは描けないので、受け取らずに失敗にする
function scenery(v: unknown): Scenery[] {
  if (v === undefined) return [];
  if (!Array.isArray(v)) throw new TownLoadError("街の地図の scenery が配列ではありません");
  return v.map((s, i) => {
    const bad = () => new TownLoadError(`街の地図の scenery の ${i + 1} 番目が正しくありません`);
    if (!isObj(s)) throw bad();
    if (s.kind === "building" && typeof s.name === "string" && Array.isArray(s.rect) && s.rect.length === 4 && s.rect.every(isNum)) {
      return { kind: "building", name: s.name, rect: s.rect as [number, number, number, number] };
    }
    if (s.kind === "slope" && typeof s.name === "string" && Array.isArray(s.rect) && s.rect.length === 4 && s.rect.every(isNum) && typeof s.up === "string" && ["n", "s", "e", "w"].includes(s.up)) {
      return { kind: "slope", name: s.name, rect: s.rect as [number, number, number, number], up: s.up as "n" | "s" | "e" | "w" };
    }
    if (s.kind === "lanterns" && pair(s.from) && pair(s.to)) return { kind: "lanterns", from: s.from, to: s.to };
    if (s.kind === "label" && typeof s.name === "string" && pair(s.at) && (s.onArt === undefined || typeof s.onArt === "boolean")) {
      return s.onArt ? { kind: "label", name: s.name, at: s.at, onArt: true } : { kind: "label", name: s.name, at: s.at };
    }
    throw bad();
  });
}

export function parseTown(body: unknown): Town {
  if (!isObj(body)) throw new TownLoadError("街の地図が JSON のオブジェクトではありません");
  const { id, name, size, background, walkable, foreground, spawn, paths, margin } = body;
  if (typeof id !== "string" || typeof name !== "string" || typeof background !== "string") throw new TownLoadError("街の地図の id・name・background が文字列ではありません");
  if (!isObj(size) || !isNum(size.width) || !isNum(size.height) || size.width <= 0 || size.height <= 0) throw new TownLoadError("街の地図の size が正しくありません");
  if (!isObj(spawn) || !isNum(spawn.x) || !isNum(spawn.y)) throw new TownLoadError("街の地図の spawn が正しくありません");
  const area = polygon(walkable, "walkable");
  const town: Town = {
    id, name, background,
    size: { width: size.width, height: size.height },
    backdrop: backdrop(body.backdrop, { width: size.width, height: size.height }),
    walkable: area,
    paths: paths === undefined ? [] : Array.isArray(paths) ? paths.map((p, i) => polygon(p, `paths の ${i + 1} 番目`)) : (() => { throw new TownLoadError("街の地図の paths が配列ではありません"); })(),
    foreground: Array.isArray(foreground) ? foreground.map((p, i) => polygon(p, `foreground の ${i + 1} 番目`)) : (() => { throw new TownLoadError("街の地図の foreground が配列ではありません"); })(),
    ...(margin === undefined ? {} : { margin: topMargin(margin) }),
    spawn: { x: spawn.x, y: spawn.y },
    scenery: scenery(body.scenery),
    places: {},  // 下で歩ける範囲（walkable と paths）を使って確かめてから入れる
    offstage: offstage(body.offstage)
  };
  if (!walkableAt(town, town.spawn.x, town.spawn.y)) throw new TownLoadError("街の地図の spawn が歩ける範囲の外にあります");
  // 住民の行動判断の方式（#30）。"llm" 以外（無い・知らない値）は、AIと表示しないよう決まった応答として扱う
  const aiDecisions = isObj(body.ai) && body.ai.decisions === "llm";
  const aiConversation = isObj(body.ai) && body.ai.conversation === "llm";
  return { ...town, places: places(body.places, town), aiDecisions, aiConversation };
}

export async function fetchTown(signal?: AbortSignal): Promise<Town> {
  let res: Response;
  try {
    res = await fetch("/api/v1/town", { headers: { Accept: "application/json" }, signal });
  } catch (e) {
    if (signal?.aborted) throw e;
    throw new TownLoadError("サーバーに接続できませんでした");
  }
  if (!res.ok) throw new TownLoadError(`街の地図を取得できませんでした（HTTP ${res.status}）`);
  let body: unknown;
  try { body = await res.json(); } catch { throw new TownLoadError("街の地図が JSON ではありません"); }
  return parseTown(body);
}
