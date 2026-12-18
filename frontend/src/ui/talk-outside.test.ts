// @vitest-environment jsdom
// 会話パネルの外（地面）を押しても閉じられる（2026-12-19 みぜ）。押した操作は閉じるだけに使い、街を歩かせない。
// 会話は住民を「押した瞬間」に開くので、その同じ指・ボタンを離したときの click では閉じない
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConversationView, type Topic } from "./ConversationView";

(globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
const onClose = vi.fn(), ground = vi.fn();
let host: HTMLDivElement, root: Root;
const q = (s: string) => host.querySelector<HTMLElement>(s)!;
const fire = (el: Element, type: string) => act(async () => { el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0 })); });
const press = async (el: Element) => { for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup", "click"]) await fire(el, t); };
const show = (topics?: Topic[]) => act(async () => {
  root.render(createElement(ConversationView, { title: "Yukiとの会話", speaker: "Yuki", badge: "x", lines: [{ speaker: "resident", text: "1" }, { speaker: "resident", text: "2" }], topics, onClose }));
});

beforeEach(() => {
  onClose.mockClear(); ground.mockClear();
  document.body.innerHTML = '<div class="world"></div><div class="host"></div>';
  document.querySelector(".world")!.addEventListener("pointerdown", ground);
  host = document.querySelector(".host")!;
  root = createRoot(host);
});
afterEach(() => act(async () => root.unmount()));

describe("会話パネルの外を押す", () => {
  it("閉じる。街の絵には押した操作が届かない（歩かない）", async () => {
    await show();
    await press(q(".talk-outside"));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(ground).not.toHaveBeenCalled();
  });

  it("会話を開いたのと同じ指を離したときの click では、閉じない", async () => {
    await show();
    await fire(q(".talk-outside"), "click");
    expect(onClose).not.toHaveBeenCalled();
  });

  it("パネルの中（文・余白・次へ）を押しても閉じず、「閉じる」ボタンは今までどおり閉じる", async () => {
    await show();
    for (const s of [".talk-window", ".talk-line", ".talk-badge", ".talk-next"]) await press(q(s));
    expect(onClose).not.toHaveBeenCalled();
    await press(q(".talk-close"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("AI の返事を待つ間は、外を押しても閉じない（「閉じる」は使える）。返事が届いたら、外を押して閉じられる", async () => {
    let answer!: (l: { speaker: "resident"; text: string }[]) => void;
    await show([{ label: "祭りの準備のこと", load: () => new Promise((r) => { answer = r; }) }]);
    await press(q(".talk-topic"));
    expect(q(".talk-line").textContent).toContain("考えています");
    await press(q(".talk-outside"));
    expect(onClose).not.toHaveBeenCalled();
    expect(q(".talk-close").hasAttribute("disabled")).toBe(false);
    await act(async () => answer([{ speaker: "resident", text: "返事" }]));
    await press(q(".talk-outside"));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
