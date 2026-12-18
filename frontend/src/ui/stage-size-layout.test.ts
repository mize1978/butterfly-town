// PC で、読み込み直後に街の絵が 868×570 → 868×521 に縮み、「話す」の列が 49px 上がっていた（1366×768 では画面の下にはみ出した）。
// 情報欄の高さ（--top-h）を測る前の幅（既定 80px で 950px）で Phaser の絵が 950×570 に作られ、測った後に枠の幅が 868px に縮んでも、
// 5:3 の枠（.world-wrap の aspect-ratio）は「中身より小さくならない」自動の最小の高さで 570 のまま残っていた。
// 街の準備ができた後に Phaser が枠を測り直して、初めて 521 になる。
// .world-wrap の最小の高さを 0 にすると、枠は最初から幅×3/5 になり、絵はその中に収まる（スマホは前から 0）。
// jsdom には配置の計算が無いので、styles.css の規則を読んで確かめる（実際の大きさは PR にブラウザで測った値を残す）
import { describe, expect, it } from "vitest";

type Fs = { readFileSync(path: URL, encoding: "utf8"): string };
const fs = (globalThis as unknown as { process: { getBuiltinModule(id: "node:fs"): Fs } }).process.getBuiltinModule("node:fs");
const css = fs.readFileSync(new URL("../styles.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

// @media の中を除いた、どの画面幅にも効く規則
function topLevel(src: string): string {
  let out = "", i = 0;
  const re = /@media[^{]*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    out += src.slice(i, m.index);
    let depth = 1, j = re.lastIndex;
    for (; j < src.length && depth > 0; j++) { if (src[j] === "{") depth++; else if (src[j] === "}") depth--; }
    i = j; re.lastIndex = j;
  }
  return out + src.slice(i);
}
const decls = (block: string, selector: string) =>
  [...block.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel]) => sel.split(",").map((s) => s.trim()).includes(selector)).map(([, , body]) => body).join(";");

// 2026-12-19：大きい画面で左右が大きく余っていたので、5:3 の固定をやめ、街の絵の枠を「画面の幅いっぱい × 残りの高さいっぱい」にした。
// 絵は引き伸ばさず、枠と同じ形に映す範囲を広げる（game/view-size.ts の desktopViewSize）
describe("PC：街の絵の枠は、残りの幅と高さをすべて使う", () => {
  const top = topLevel(css), wrap = decls(top, ".world-wrap"), stage = decls(top, ".town-stage");

  it("枠の形を 5:3 に固定せず、残りの高さまで伸ばす", () => {
    expect(wrap).not.toMatch(/aspect-ratio/);
    expect(wrap).toMatch(/width:\s*100%/);
    expect(wrap).toMatch(/flex:\s*1/);
    expect(stage).toMatch(/width:\s*100%/);
    expect(stage).toMatch(/flex:\s*1/);
  });

  it("枠の最小の高さは 0：先に大きく作られた絵に引っ張られて、画面からはみ出さない", () => {
    expect(wrap).toMatch(/min-height:\s*0(?![.\d])/);
    expect(stage).toMatch(/min-height:\s*0(?![.\d])/);
  });

  it("出来事の文が長くても、帯の高さは決まった分まで（街の絵の大きさが変わらない）", () => {
    expect(decls(top, ".slot-result")).toMatch(/max-height/);
  });
});

// ノートPC（高さ 720 前後）では、上下の帯だけで 245px ほど使い、街が低く・人物が小さくなっていた
describe("PC：高さの低い画面では、上下の帯を薄くして街を高くする", () => {
  const at = css.indexOf("@media (min-width: 641px) and (min-height: 481px) and (max-height: 820px)");
  it("スマホの条件（幅640以下・高さ480以下）と重ならない", () => expect(at).toBeGreaterThan(-1));
  it("ヘッダー・時間帯のボタン・話すのボタンを低くする（押せる高さ 36px は保つ）", () => {
    const block = css.slice(at, css.indexOf("\n}", at));
    for (const sel of [".town-frame .bar", ".slot-button", ".town-actions .btn"]) expect(block, sel).toContain(sel);
    for (const [, h] of block.matchAll(/min-height:\s*(\d+)px/g)) expect(Number(h)).toBeGreaterThanOrEqual(36);
  });
});
