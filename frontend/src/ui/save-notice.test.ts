// @vitest-environment jsdom
// 保存についての案内が、いまの実装と合っていること。
// 実装：ゲストの街（時間帯・住民・記憶・出来事）は Rails に保存され、同じブラウザなら開き直しても続きから戻る。
// 未対応：アカウントへの街の引き継ぎ（#40・#41）、衣装・修理の進み具合の保存（#42・#44）。歩いた位置も保存しない。
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AuthScreen } from "./AuthScreen";
import { HowToBody } from "./HowToScreen";
import { TitleScreen } from "./TitleScreen";
import { TownMenu } from "./TownMenu";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// トップの水の表示は描画中に matchMedia（動きを減らす設定）を見るが、jsdom には無いので「設定なし」を返す
if (!window.matchMedia) {
  window.matchMedia = (query: string) => ({ matches: false, media: query, onchange: null, addListener: () => {}, removeListener: () => {},
    addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }) as MediaQueryList;
}

const NOTICE = "ゲストの街は、同じブラウザで続きから遊べます。アカウントへの街の引き継ぎと、衣装・修理の進み具合の保存は未対応です。";
// 実装と合わない古い案内（街そのものが保存されない・開き直すと最初から、と読めるもの）
const WRONG = [
  "街の保存はまだできません",
  "街はゲストと同じく保存されません",
  "街の進み具合はまだ保存されません",
  "最初からになります",
  "この街は保存されていません",
  "保存せずにトップへ戻る",
  "この試作版では、まだ保存されません",
  "街は保存されません"
];

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
});

const noop = () => {};
async function show(el: ReactElement) {
  await act(async () => { root.render(el); });
  return host.textContent ?? "";
}
async function click(label: string) {
  const button = [...host.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(label));
  expect(button, label).toBeTruthy();
  await act(async () => { button!.click(); });
  return host.textContent ?? "";
}
function expectAccurate(text: string) {
  expect(text).toContain(NOTICE);
  for (const w of WRONG) expect(text).not.toContain(w);
}

const title = (user: { email: string } | null) => createElement(TitleScreen, {
  onGuest: noop, onHowTo: noop, onLastResult: noop, starting: false, notices: [],
  user: user as never, onRegister: noop, onLogin: noop, onLogout: noop, leaving: false
});

describe("保存についての案内", () => {
  // トップは水の絵（画像の読み込み）を動かさないよう、効果を走らせない静的な描画で文だけを確かめる
  const staticText = (el: ReactElement) => renderToStaticMarkup(el).replace(/<[^>]+>/g, "");
  it("トップ（ログイン前）", () => expectAccurate(staticText(title(null))));
  it("トップ（ログイン中）", () => expectAccurate(staticText(title({ email: "player@example.test" }))));

  // アカウントに保存した街を開く「つづきから」は未実装。押せないボタンは並べず、説明と戻り方だけを出す
  it("トップに押せない「つづきから」ボタンを出さず、進行中の街への戻り方は書く", () => {
    for (const user of [null, { email: "player@example.test" }]) {
      const html = renderToStaticMarkup(title(user));
      expect(html).not.toMatch(/<button[^>]*>つづきから<\/button>/);
      expect(staticText(title(user))).toContain("進行中の街へは「ゲストで遊ぶ」から戻れます。");
    }
  });

  it("登録画面とログイン画面", async () => {
    for (const mode of ["register", "login"] as const) {
      expectAccurate(await show(createElement(AuthScreen, { key: mode, mode, onDone: noop, onSwitch: noop, onBack: noop })));
    }
  });

  it("遊び方", async () => expectAccurate(await show(createElement(HowToBody))));

  it("街のメニューの「保存・中断」", async () => {
    await show(createElement(TownMenu, { onClose: noop, onExitToTitle: noop }));
    expectAccurate(await click("保存・中断"));
  });

  it("街のメニューの「トップへ戻る」", async () => {
    await show(createElement(TownMenu, { onClose: noop, onExitToTitle: noop }));
    expectAccurate(await click("トップへ戻る"));
  });
});
