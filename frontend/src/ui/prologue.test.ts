// @vitest-environment jsdom
// 街に入る前の短いプロローグ（2026-12-19 みぜ）。新しい街だけに出し、続きからは現在の日時だけを短く見せる
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PROLOGUE, resumeLine } from "../game/prologue";
import { TownScreen } from "./TownScreen";

vi.mock("./GameView", () => ({ GameView: () => createElement("div", { className: "world" }) }));
type Fs = { readFileSync(path: string, encoding: "utf8"): string };
const proc = (globalThis as unknown as { process: { getBuiltinModule(id: string): unknown; cwd(): string } }).process;
const read = (rel: string) => (proc.getBuiltinModule("node:fs") as Fs).readFileSync(`${proc.cwd()}/../backend/config/${rel}`, "utf8");

const state = { status: "in_progress", timeIndex: 0, timeSlots: 15, festivalProgress: 0, interventionsLeft: 3, talkAvailable: true,
  residents: [{ key: "a", locationKey: "plaza" }, { key: "b", locationKey: "home_b" }, { key: "c", locationKey: "shop" }] };
let host: HTMLDivElement, root: Root, reduced: boolean;
const nop = () => {};
const onIntroDone = vi.fn();
const show = (intro: "new" | "resume" | null, over = {}) => act(async () => {
  root.render(createElement(TownScreen, { playthrough: { ...state, ...over }, intro, onIntroDone, onPlaythroughChange: nop, onExitToTitle: nop, onShowResult: nop }));
});
const button = (t: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(t));
const wait = (ms: number) => act(async () => { vi.advanceTimersByTime(ms); });

beforeEach(() => {
  vi.useFakeTimers();
  reduced = false; onIntroDone.mockClear();
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  window.matchMedia = ((q: string) => ({ matches: q.includes("reduced-motion") && reduced, addEventListener: nop, removeEventListener: nop })) as unknown as typeof window.matchMedia;
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn(async () => new Response(read("towns/town-loop.json"), { status: 200 })));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("プロローグの文章は、住民の設定と合っている", () => {
  it("Tetsu が来なかったのは去年の祭りの「準備」。Ren はそれを覚えていて、理由は知らない", () => {
    const yml = read("residents.yml");
    expect(yml).toContain("e1: Bは昨年の準備に参加しなかった");
    const ren = yml.slice(yml.indexOf("name: Ren"), yml.indexOf("name: Tetsu"));
    expect(ren).toContain("fact_key: e1");
    expect(ren).not.toContain("fact_key: e2");
    expect(PROLOGUE.flat()[0]).toBe("去年の祭りの準備に、Tetsuは来なかった。");
  });
  it("続きからは、日と時間帯を短く書く", () => {
    expect(resumeLine({ timeIndex: 4 })).toBe("2日目・昼 — 街の続きを始める");
  });
});

describe("街へ入ったとき", () => {
  it("新しい街：プロローグを出し、その間は街を操作できない。押すと消えて、Ren への案内を1つだけ出す", async () => {
    await show("new");
    const dialog = host.querySelector('[role="dialog"]')!;
    for (const line of PROLOGUE.flat()) expect(dialog.textContent).toContain(line);
    expect(host.querySelector(".town-stage")!.hasAttribute("inert")).toBe(true);
    const go = button("まずは、話を聞きにいく")!;
    expect(document.activeElement).toBe(go);
    await act(async () => { go.click(); go.click(); });
    expect(host.querySelector(".prologue.leaving")).not.toBeNull();
    await wait(2000);
    expect(host.querySelector(".prologue")).toBeNull();
    expect(host.querySelector(".town-stage")!.hasAttribute("inert")).toBe(false);
    expect(onIntroDone).toHaveBeenCalledTimes(1);
    expect(host.querySelector("#talk-hint")!.textContent!.trim()).toBe("近くのRenに話しかけてみよう。");
    expect(host.querySelector(".town-info:not(.town-info-probe) .errand-badge")).toBeNull();
  });

  it("動きを減らす設定：フェードを待たずに切り替える", async () => {
    reduced = true;
    await show("new");
    await act(async () => { button("まずは、話を聞きにいく")!.click(); });
    expect(host.querySelector(".prologue")).toBeNull();
  });

  it("続きから：プロローグは出さず、日時を短く出して自分で消える。街はすぐ操作できる", async () => {
    await show("resume", { timeIndex: 4 });
    expect(host.querySelector(".prologue")).toBeNull();
    expect(host.querySelector(".town-stage")!.hasAttribute("inert")).toBe(false);
    expect(host.querySelector(".resume-note")!.textContent).toBe("2日目・昼 — 街の続きを始める");
    await wait(5000);
    expect(host.querySelector(".resume-note")).toBeNull();
    expect(host.querySelector(".town-info:not(.town-info-probe) .errand-badge")).not.toBeNull();
  });
});
