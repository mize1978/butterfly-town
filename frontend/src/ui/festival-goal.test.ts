// @vitest-environment jsdom
// 祭りの準備の目標（成功ライン）を、結果を見る前から街の画面に出す（2026-12-19 みぜ）。数は Rails の success_progress をそのまま使う
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parsePlaythrough } from "../api/playthrough";
import { TownScreen } from "./TownScreen";

vi.mock("./GameView", () => ({ GameView: () => createElement("div", { className: "world" }) }));
type Fs = { readFileSync(path: string, encoding: "utf8"): string };
const proc = (globalThis as unknown as { process: { getBuiltinModule(id: string): unknown; cwd(): string } }).process;
const townJson = () => (proc.getBuiltinModule("node:fs") as Fs).readFileSync(`${proc.cwd()}/../backend/config/towns/town-loop.json`, "utf8");
const raw = { status: "in_progress", time_index: 1, time_slots: 15, festival_progress: 1, success_progress: 7, interventions_left: 2, talk_available: true, residents: [{ key: "a", location_key: "plaza" }] };
const nop = () => {};
let host: HTMLDivElement, root: Root, phone: boolean;
const show = () => act(async () => {
  root.render(createElement(TownScreen, { playthrough: parsePlaythrough(raw), intro: null, onPlaythroughChange: nop, onExitToTitle: nop, onShowResult: nop }));
});

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  window.matchMedia = ((q: string) => ({ matches: phone && !q.includes("reduced-motion"), addEventListener: nop, removeEventListener: nop })) as unknown as typeof window.matchMedia;
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn(async () => new Response(townJson(), { status: 200 })));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

describe("祭りの準備の目標", () => {
  it("PC：情報欄に「祭りの準備 1/7」と出す", async () => {
    phone = false;
    await show();
    expect(host.querySelector(".town-info:not(.town-info-probe) .town-status")!.textContent).toContain("祭りの準備 1/7");
  });

  it("スマホ：「街の情報」を開かなくても見える", async () => {
    phone = true;
    await show();
    expect(host.querySelector(".town-status")).toBeNull();
    expect(host.querySelector(".festival-goal")!.textContent).toBe("祭りの準備 1/7");
  });
});
