// @vitest-environment jsdom
// 開いたら必ずトップ。進行中の街があれば「続きから遊ぶ」で、着せ替えもプロローグも挟まず街へ戻る
// （2026-12-19 みぜ：前の街が残っていると、トップを飛ばして毎回 5/15 の街から始まっていた）
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

vi.mock("../title/TitleWater", () => ({ TitleWater: () => null, initialWaterOn: () => false, saveWaterOn: () => {} }));
vi.mock("./TownScreen", () => ({ TownScreen: ({ intro, playthrough, onExitToTitle }: { intro: string | null; playthrough: { timeIndex: number }; onExitToTitle: () => void }) =>
  createElement("button", { className: "town", "data-intro": intro, "data-time": playthrough.timeIndex, onClick: onExitToTitle }, "街からトップへ") }));

const town = (time_index: number) => ({ status: "in_progress", time_index, time_slots: 15, festival_progress: 2, interventions_left: 2, residents: [] });
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
let host: HTMLDivElement, root: Root, current: ReturnType<typeof town> | null, down: boolean;
const posts = vi.fn();
const button = (t: string) => [...host.querySelectorAll("button")].find((b) => b.textContent === t);
const click = (t: string) => act(async () => { expect(button(t), t).toBeDefined(); button(t)!.click(); });
const mount = () => act(async () => { root.render(createElement(App)); });

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  window.scrollTo = (() => {}) as typeof window.scrollTo;
  current = null; down = false; posts.mockClear();
  vi.stubGlobal("fetch", vi.fn(async (url: string, init?: RequestInit) => {
    if (url === "/api/v1/session") return json({ user: null });
    if (url !== "/api/v1/playthrough") return json({}, 404);
    if (down) throw new TypeError("offline");
    if (init?.method === "POST") { posts(); if (current) return json(current, 200); current = town(0); return json(current, 201); }
    return current ? json(current) : json({}, 404);
  }));
  host = document.body.appendChild(document.createElement("div")); root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

describe("開いたときは、必ずトップから", () => {
  it("進行中の街があっても、街へ飛ばずにトップを出し、どこからの続きかを書く", async () => {
    current = town(4);
    await mount();
    expect(host.querySelector(".town")).toBeNull();
    expect(button("続きから遊ぶ →")).toBeDefined();
    expect(button("ゲストで遊ぶ →")).toBeUndefined();
    expect(host.textContent).toContain("2日目・昼から");
  });

  it("「続きから遊ぶ」で、着せ替えを挟まず、いまの進行のまま街へ戻る", async () => {
    current = town(4);
    await mount();
    current = town(5); // 別のタブで進んだ
    await click("続きから遊ぶ →");
    const t = host.querySelector<HTMLElement>(".town")!;
    expect(t.dataset).toMatchObject({ time: "5", intro: "resume" });
  });

  it("街からトップへ戻っても「続きから遊ぶ」", async () => {
    current = town(4);
    await mount();
    await click("続きから遊ぶ →");
    await click("街からトップへ");
    expect(button("続きから遊ぶ →")).toBeDefined();
  });

  it("進行中の街が無ければ「ゲストで遊ぶ」で、新しい街は着せ替えとプロローグから", async () => {
    await mount();
    await click("ゲストで遊ぶ →");
    await click("この姿で街へ →");
    expect(host.querySelector<HTMLElement>(".town")!.dataset.intro).toBe("new");
  });

  it("つながらないときは、トップに理由を出して押し直せる。進行は消えない", async () => {
    current = town(4);
    await mount();
    down = true;
    await click("続きから遊ぶ →");
    expect(host.querySelector('[role="alert"]')!.textContent).toContain("もう一度");
    down = false;
    await click("続きから遊ぶ →");
    expect(host.querySelector<HTMLElement>(".town")!.dataset.time).toBe("4");
  });
});
