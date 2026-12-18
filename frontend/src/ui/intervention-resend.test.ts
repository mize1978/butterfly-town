// @vitest-environment jsdom
// 介入の返事だけが届かなかったとき（サーバーでは成立済み）、内容を変えて送り直すと2回分減っていた（2026-12-19 本番で再現：残り3→1）。
// 同じ送信番号で1度だけ自動で送り直し、それでも結果が分からない間は、内容を変えられないようにする
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlaythroughState } from "../api/playthrough";
import { InterventionPanel } from "./InterventionPanel";

const raw = (left: number) => ({ status: "in_progress", time_index: 0, time_slots: 15, festival_progress: 0, success_progress: 7, result: null, interventions_left: left, talk_available: true, residents: [{ key: "a", location_key: "plaza" }] });
const before = { status: "in_progress", timeIndex: 0, timeSlots: 15, festivalProgress: 0, interventionsLeft: 3, talkAvailable: true, residents: [] } as unknown as PlaythroughState;
const ok = (status = 200) => new Response(JSON.stringify({ state: raw(2), event: { kind: "rumored", actor_key: "player", target_key: "a", fact_key: "e1", payload: {} } }), { status });
let host: HTMLDivElement, root: Root;
const changed = vi.fn(), done = vi.fn(), send = vi.fn();
const bodies = () => send.mock.calls.map(([, init]) => JSON.parse((init as RequestInit).body as string));
const button = (t: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.includes(t))!;
const click = (t: string) => act(async () => { button(t).click(); });

beforeEach(async () => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  for (const f of [changed, done, send]) f.mockReset();
  vi.stubGlobal("fetch", send);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  await act(async () => root.render(createElement(InterventionPanel, { playthrough: before, slotSending: false, onPlaythroughChange: changed, onDone: done, onSendingChange: () => {} })));
  await click("介入");
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

describe("介入の返事が届かなかったとき", () => {
  it("同じ送信番号で1度だけ自動で送り直し、成立していれば残り回数と出来事を画面に合わせる", async () => {
    send.mockRejectedValueOnce(new TypeError("network")).mockResolvedValueOnce(ok());
    await click("介入する");
    const [a, b] = bodies();
    expect(send).toHaveBeenCalledTimes(2);
    expect(b).toEqual(a);
    expect(changed.mock.calls[0][0].interventionsLeft).toBe(2);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it("2度とも届かなければ、結果が分かるまで内容を変えられない。押し直しは同じ送信番号・同じ内容になる", async () => {
    send.mockRejectedValue(new TypeError("network"));
    await click("介入する");
    expect(send).toHaveBeenCalledTimes(2);
    expect(done).not.toHaveBeenCalled();
    for (const e of host.querySelectorAll<HTMLInputElement>("input, select")) expect(e.matches(":disabled"), e.outerHTML).toBe(true);
    expect(host.querySelector('[role="alert"]')!.textContent).toContain("同じ介入");
    await click("やめる"); await click("介入"); // 閉じて開き直しても同じ
    for (const e of host.querySelectorAll<HTMLInputElement>("input, select")) expect(e.matches(":disabled")).toBe(true);
    send.mockReset().mockResolvedValueOnce(ok());
    const first = bodies();
    await click("介入する");
    expect(first).toEqual([]);
    expect(bodies()).toHaveLength(1);
    expect(done).toHaveBeenCalledTimes(1);
    await click("介入"); // 結果が分かったので、次の介入は選べる
    for (const e of host.querySelectorAll<HTMLInputElement>("input, select")) expect(e.matches(":disabled")).toBe(false);
  });

  it("断られた（409）ときは結果が分かっているので、送り直さず、内容も変えられる", async () => {
    send.mockResolvedValueOnce(new Response(JSON.stringify({ error: "too_late", state: raw(3) }), { status: 409 }));
    await click("介入する");
    expect(send).toHaveBeenCalledTimes(1);
    expect(host.querySelector<HTMLSelectElement>("select")!.disabled).toBe(false);
  });
});
