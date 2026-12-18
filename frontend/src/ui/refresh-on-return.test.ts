// @vitest-environment jsdom
// 別のタブで進めた・介入した・話した後に街の画面へ戻ると、最新の状態に合わせる（2026-12-19。古い「残り3回」のまま介入して3→1に見えた）。
// 送信の途中・送信が始まる前の読み直しの結果で、新しい状態を上書きしない
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlaythroughState } from "../api/playthrough";
import { TownScreen } from "./TownScreen";

vi.mock("./GameView", () => ({ GameView: ({ session }: { session: { onOpen: ((id: string) => void) | null } }) => createElement("button", { className: "ren", onClick: () => session.onOpen?.("resident-a") }) }));
type Fs = { readFileSync(path: string, encoding: "utf8"): string };
const proc = (globalThis as unknown as { process: { getBuiltinModule(id: string): unknown; cwd(): string } }).process;
const townJson = (proc.getBuiltinModule("node:fs") as Fs).readFileSync(`${proc.cwd()}/../backend/config/towns/town-loop.json`, "utf8");
const RES = [{ key: "a", location_key: "plaza" }, { key: "b", location_key: "home_b" }, { key: "c", location_key: "shop" }];
const raw = (o = {}) => ({ status: "in_progress", time_index: 0, time_slots: 15, festival_progress: 0, interventions_left: 3, talk_available: true, residents: RES, ...o });
const first: PlaythroughState = { status: "in_progress", timeIndex: 0, timeSlots: 15, festivalProgress: 0, interventionsLeft: 3, talkAvailable: true, residents: RES.map((r) => ({ key: r.key, locationKey: r.location_key })) };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const nop = () => {};
type Call = { path: string; method: string; body: Record<string, unknown>; answer: (r: Response) => Promise<void>; lose: () => Promise<void> };
let host: HTMLDivElement, root: Root, calls: Call[], clock: number;
const App = () => { const [p, set] = useState<PlaythroughState | null>(first); return createElement(TownScreen, { playthrough: p, onPlaythroughChange: set, onExitToTitle: nop, onShowResult: nop }); };
const button = (t: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(t))!;
const click = (t: string) => act(async () => { button(t).click(); });
const back = () => act(async () => { clock += 5000; document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("focus")); });
const last = (path: string, method = "GET") => calls.filter((c) => c.path === path && c.method === method).at(-1)!;
const count = (path: string, method = "GET") => calls.filter((c) => c.path === path && c.method === method).length;
const left = () => host.querySelector(".intervention-button small")!.textContent;
const status = () => host.querySelector(".town-info:not(.town-info-probe) .town-status")!.textContent;
const P = "playthrough", RESULT = "result", SLOT = "time_slots", TALK = "conversations", IV = "interventions";
const slotBody = (t: number, o = {}) => ({ state: raw({ time_index: t, ...o }), time_slot: { time_index: t - 1, status: "confirmed", attempt: 1, events: [], rejected: [] } });

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  calls = []; clock = 1_000_000;
  vi.spyOn(Date, "now").mockImplementation(() => clock);
  window.matchMedia = (() => ({ matches: false, addEventListener: nop, removeEventListener: nop })) as unknown as typeof window.matchMedia;
  vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
  vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit = {}) => {
    if (url.includes("/town")) return Promise.resolve(new Response(townJson));
    return new Promise<Response>((ok, ng) => calls.push({ path: url.split("/").pop()!, method: init.method ?? "GET", body: init.body ? JSON.parse(init.body as string) : {},
      answer: (r) => act(async () => ok(r)), lose: () => act(async () => ng(new TypeError("network"))) }));
  }));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root.render(createElement(App)));
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe("街の画面に戻ったとき", () => {
  it("残り回数・時間帯・会話済みを最新に合わせ、変わったことを知らせる。続けて届く2つの合図でも読み直しは1回", async () => {
    await back();
    expect(count(P)).toBe(1);
    await last(P).answer(json(raw({ time_index: 2, interventions_left: 1, talk_available: false })));
    expect(left()).toBe("残り1回");
    expect(status()).toContain("時間帯 3/15");
    expect(host.querySelector("#slot-result")!.textContent).toContain("ほかの画面で街が進んでいました");
    await act(async () => host.querySelector<HTMLElement>(".ren")!.click());
    expect(host.querySelector<HTMLButtonElement>(".talk-topic")!.disabled).toBe(true);
  });

  it("変わっていなければ何も知らせない。読めなかったときも表示はそのまま", async () => {
    await back();
    await last(P).answer(json(raw()));
    await back();
    await last(P).lose();
    expect(left()).toBe("残り3回");
    expect(host.querySelector("#slot-result")!.textContent).not.toContain("ほかの画面");
  });

  it("裏に回ったときは読み直さない", async () => {
    vi.spyOn(document, "visibilityState", "get").mockReturnValue("hidden");
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(count(P)).toBe(0);
  });

  it("別の画面で最後まで進んでいたら「結果を見る」に変える", async () => {
    await back();
    await last(P).answer(json({ error: "not_started" }, 404));
    await last(RESULT).answer(json({ result: "failure", festival_progress: 6, success_progress: 7, time_slots: 15, interventions_used: 3, events: [] }));
    expect(button("結果を見る")).toBeTruthy();
    expect(status()).toContain("祭りの準備 6");
  });
});

describe("送信と重なったとき", () => {
  it("送っている間に戻っても読み直さず、応答が届いてから1回だけ読み直す", async () => {
    await click("時間帯を進める");
    await back();
    expect(count(P)).toBe(0);
    await last(SLOT, "POST").answer(json(slotBody(1)));
    expect(count(P)).toBe(1);
    await last(P).answer(json(raw({ time_index: 1 })));
    expect(status()).toContain("時間帯 2/15");
  });

  it("読み直しの途中で送ったら、その読み直しの結果（古い状態）では上書きしない", async () => {
    await back();
    const old = last(P);
    await click("時間帯を進める");
    await last(SLOT, "POST").answer(json(slotBody(1)));
    await old.answer(json(raw({ interventions_left: 2 })));
    expect(status()).toContain("時間帯 2/15");
    expect(left()).toBe("残り3回");
    expect(count(P)).toBe(2); // 送信が終わってから読み直している
  });

  it("介入の送信中も同じ", async () => {
    await click("介入");
    await click("介入する");
    await back();
    expect(count(P)).toBe(0);
    await last(IV, "POST").answer(json({ state: raw({ interventions_left: 2 }), event: { kind: "rumored", actor_key: "player", target_key: "a", fact_key: "e1", payload: {} } }, 201));
    expect(left()).toBe("残り2回");
    expect(count(P)).toBe(1);
  });

  it("時間帯の応答が届かず、戻ったら進んでいた：「もう一度送る」を消し、次の時間帯を誤って進めない", async () => {
    await click("時間帯を進める");
    await last(SLOT, "POST").lose();
    expect(button("もう一度送る")).toBeTruthy();
    await back();
    await last(P).answer(json(raw({ time_index: 1 })));
    expect(button("もう一度送る")).toBeUndefined();
    expect(button("時間帯を進める")).toBeTruthy();
  });

  it("会話の返事が届かなかった：戻って「話した」と分かっても、同じ話題は同じ送信番号で送り直して返事を受け取れる", async () => {
    await act(async () => host.querySelector<HTMLElement>(".ren")!.click());
    await click("祭りの準備のこと");
    const id = last(TALK, "POST").body.request_id;
    await back();
    expect(count(P)).toBe(0);
    await last(TALK, "POST").lose();
    await last(P).answer(json(raw({ talk_available: false })));
    await click("閉じる");
    await act(async () => host.querySelector<HTMLElement>(".ren")!.click());
    expect(button("ほかの住民のこと").hasAttribute("disabled")).toBe(true);
    await click("祭りの準備のこと");
    expect(count(TALK, "POST")).toBe(2);
    expect(last(TALK, "POST").body.request_id).toBe(id);
  });

  it("会話を開いたまま、その住民が別の画面で移動していても、会話の画面は消えず閉じられる", async () => {
    await act(async () => host.querySelector<HTMLElement>(".ren")!.click());
    await back();
    await last(P).answer(json(raw({ time_index: 2, residents: [{ key: "a", location_key: "home_a" }, ...RES.slice(1)] })));
    expect(host.querySelector(".talk-window")).not.toBeNull();
    await click("閉じる");
    expect(host.querySelector(".town-stage")!.hasAttribute("inert")).toBe(false);
  });
});
