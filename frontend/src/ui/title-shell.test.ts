// ログイン・登録も、トップと同じ街の背景の上のカードで見せる（2026-12-19 みぜ：壮大な街から急に事務画面になる落差をなくす）。
// 背景は App が共通の TitleShell で持ち、画面を切り替えても作り直さない（絵・川の流れ・音が途切れない）
import { createElement, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AuthScreen } from "./AuthScreen";
import { DressScreen } from "./DressScreen";
import { HowToScreen } from "./HowToScreen";
import { LegalScreen, PRIVACY, TERMS } from "./LegalScreen";
import { ResultScreen } from "./ResultScreen";
import { TitleShell } from "./TitleShell";

type Fs = { readFileSync(path: URL, encoding: "utf8"): string };
const fs = (globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }).process.getBuiltinModule("node:fs") as Fs;
const nop = () => {};
(globalThis as unknown as { window?: unknown }).window ??= { matchMedia: () => ({ matches: true }) };

describe("トップと、ログイン・登録の背景", () => {
  it("共通の枠に、街の絵と音・水の動きのボタンがある", () => {
    const html = renderToStaticMarkup(createElement(TitleShell, null, createElement("p", null, "中身")));
    expect(html).toContain('class="title-visual"');
    expect(html).toContain("音：オフ");
    expect(html).toContain("水の動き：");
    expect(html).toContain("<p>中身</p>");
  });

  it.each(["login", "register"] as const)("%s は、帯のある事務的な枠ではなく、トップと同じカードで出る", (mode) => {
    const html = renderToStaticMarkup(createElement(AuthScreen, { mode, onDone: nop, onSwitch: nop, onBack: nop }));
    expect(html).toMatch(/<main class="title-card auth-card"/);
    expect(html).toContain("Butterfly Town");
    expect(html).not.toContain('class="bar"');
  });

  it("App は、トップ・登録・ログインを同じ TitleShell で包む（切り替えても背景を作り直さない）", () => {
    const app = fs.readFileSync(new URL("./App.tsx", import.meta.url), "utf8");
    expect(app).toMatch(/case "title":\s*return <TitleShell>/);
    expect(app).toMatch(/case "login":\s*return <TitleShell><AuthScreen/);
  });
});

describe("遊び方・規約・結果・着せ替えも、街の背景の上の幅広のカードで出す", () => {
  const pages: [string, ReactElement][] = [
    ["遊び方", createElement(HowToScreen, { onStart: nop, onBack: nop })],
    ["利用規約", createElement(LegalScreen, { doc: TERMS, onBack: nop })],
    ["プライバシーポリシー", createElement(LegalScreen, { doc: PRIVACY, onBack: nop })],
    ["祭りの結果", createElement(ResultScreen, { onRetry: nop, onTitle: nop, starting: false })],
    ["着せ替え", createElement(DressScreen, { onEnter: nop, onBack: nop })]
  ];
  it.each(pages)("%s は、帯のある枠ではなく幅広のカードで、本文はカードの中を縦に送れる（キーボードでも）", (name, page) => {
    const html = renderToStaticMarkup(page);
    expect(html).toMatch(/<main class="title-card wide-card/);
    expect(html).toContain(`<div class="wide-body" role="region" aria-label="${name}" tabindex="0">`);
    expect(html).not.toContain('class="bar"');
  });

  it("App は、街のほかの画面を全部 TitleShell で包む（最初の確認中も）", () => {
    const app = fs.readFileSync(new URL("./App.tsx", import.meta.url), "utf8");
    for (const tag of ["LegalScreen", "HowToScreen", "DressScreen", "ResultScreen"]) {
      const uses = app.match(new RegExp(`return [^\\n]*<${tag}`, "g")) ?? [];
      expect(uses.length, tag).toBeGreaterThan(0);
      for (const u of uses) expect(u).toContain(`<TitleShell><${tag}`);
    }
    expect(app).not.toContain("<Frame");
  });
});
