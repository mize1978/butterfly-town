import { afterEach, describe, expect, it, vi } from "vitest";
import loopMap from "../../../backend/config/towns/town-loop.json";
import { fetchTown, parseTown, TownLoadError } from "./town";

const clone = () => structuredClone(loopMap) as Record<string, unknown>;

describe("住民の判断の方式（#30）", () => {
  it("ai.decisions が llm なら、住民の行動判断はAI（aiDecisions: true）", () => {
    expect(parseTown({ ...clone(), ai: { decisions: "llm", conversation: "fixed" } }).aiDecisions).toBe(true);
  });

  it("fixed・指定なし・知らない値は、決まった応答として扱う（AIと表示しない）", () => {
    expect(parseTown({ ...clone(), ai: { decisions: "fixed", conversation: "fixed" } }).aiDecisions).toBe(false);
    expect(parseTown(clone()).aiDecisions).toBe(false);
    expect(parseTown({ ...clone(), ai: { decisions: "gpt" } }).aiDecisions).toBe(false);
  });
  it("ai.conversation が llm のときだけ、会話の返事はAI（aiConversation: true・#32）", () => {
    expect(parseTown({ ...clone(), ai: { decisions: "llm", conversation: "llm" } }).aiConversation).toBe(true);
    expect(parseTown({ ...clone(), ai: { decisions: "llm", conversation: "fixed" } }).aiConversation).toBe(false);
    expect(parseTown(clone()).aiConversation).toBe(false);
  });
});

describe("街の地図の検証（parseTown）", () => {
  it("Rails が返す地図（backend/config/towns）をそのまま受け取れる", () => {
    const t = parseTown(loopMap);
    expect(t.id).toBe("town-loop");
    expect(t.size).toEqual({ width: 3000, height: 2098 });
    expect(t.spawn).toEqual({ x: 1600, y: 1300 });
    expect(t.walkable.length).toBeGreaterThanOrEqual(3);
    expect(t.paths?.length).toBeGreaterThan(0);
    expect(t.backdrop).toEqual({ x: 0, y: 0, width: 3000, height: 2098 }); // 街全体の絵を、そのまま地図に置く
    expect(t.scenery).toEqual([]);
  });

  it("paths・backdrop・scenery が無い地図（広場1枚だけ）も受け取れ、絵は街全体に広げる", () => {
    const { paths: _p, backdrop: _b, scenery: _s, ...rest } = clone();
    const t = parseTown({ ...rest, size: { width: 3300, height: 2310 } });
    expect(t.paths).toEqual([]);
    expect(t.backdrop).toEqual({ x: 0, y: 0, width: 3300, height: 2310 });
    expect(t.scenery).toEqual([]);
  });

  // #31：住民の場所の立ち位置（places）と、街の絵の外の場所（offstage）
  it("住民の場所ごとの立ち位置と、街の絵の外の場所を受け取れる", () => {
    const t = parseTown(loopMap);
    expect(Object.keys(t.places ?? {}).sort()).toEqual(["plaza", "shop"]);
    expect(t.places?.shop.name).toBe("店");
    expect(t.places?.plaza.name).toBe("広場");
    expect(t.offstage).toEqual({ home_a: "家", home_b: "家", home_c: "家" });
  });

  it.each([
    ["オブジェクトでない", () => [1, 2]],
    ["歩ける範囲が2点しかない", () => ({ ...clone(), walkable: [[0, 0], [1, 1]] })],
    ["座標が数値でない", () => ({ ...clone(), foreground: [[[0, 0], ["a", 1], [2, 2]]] })],
    ["大きさが0", () => ({ ...clone(), size: { width: 0, height: 1024 } })],
    ["出現位置が無い", () => { const b = clone(); delete b.spawn; return b; }],
    ["出現位置が歩ける範囲の外", () => ({ ...clone(), spawn: { x: 10, y: 10 } })],
    ["立ち位置（places）が無い", () => { const b = clone(); delete b.places; return b; }],
    ["立ち位置が歩ける範囲の外", () => ({ ...clone(), places: { plaza: { name: "広場", stands: [{ x: 10, y: 10 }] } } })],
    ["街の絵の外の場所（offstage）の呼び方が文字列でない", () => ({ ...clone(), offstage: { home_a: 1 } })],
    ["道（paths）に2点しかない多角形がある", () => ({ ...clone(), paths: [[[0, 0], [1, 1]]] })],
    ["背景の置き場所（backdrop）の大きさが0", () => ({ ...clone(), backdrop: { x: 0, y: 0, width: 0, height: 10 } })],
    ["仮の建物（scenery）の範囲が数値でない", () => ({ ...clone(), scenery: [{ kind: "building", name: "店", rect: [0, "a", 1, 1] }] })],
    ["場所の名前（scenery）の onArt が真偽値でない", () => ({ ...clone(), scenery: [{ kind: "label", name: "札", at: [0, 0], onArt: "yes" }] })],
    ["坂道（scenery）の上り坂の向きが分からない", () => ({ ...clone(), scenery: [{ kind: "slope", name: "坂", rect: [0, 0, 10, 10], up: "up" }] })]
  ])("%s 地図は描画の前に失敗にする", (_name, body) => {
    expect(() => parseTown(body())).toThrow(TownLoadError);
  });
});

describe("街の地図の取得（fetchTown）", () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const stub = (impl: () => Promise<Response>) => vi.stubGlobal("fetch", vi.fn(impl));

  it("GET /api/v1/town を呼び、検証した地図を返す", async () => {
    const f = vi.fn(async () => new Response(JSON.stringify(loopMap), { status: 200 }));
    vi.stubGlobal("fetch", f);
    await expect(fetchTown()).resolves.toMatchObject({ id: "town-loop" });
    expect(f).toHaveBeenCalledWith("/api/v1/town", expect.objectContaining({ headers: { Accept: "application/json" } }));
  });

  it("HTTP エラーは状態コードつきの失敗にする", async () => {
    stub(async () => new Response("", { status: 500 }));
    await expect(fetchTown()).rejects.toThrow("HTTP 500");
  });

  it("接続できないときは、接続の失敗として伝える", async () => {
    stub(async () => { throw new TypeError("Failed to fetch"); });
    await expect(fetchTown()).rejects.toThrow("サーバーに接続できませんでした");
  });

  it("JSON でない応答は失敗にする", async () => {
    stub(async () => new Response("<html>", { status: 200 }));
    await expect(fetchTown()).rejects.toThrow("JSON ではありません");
  });
});
