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

describe("PC：読み込み直後に街の絵の大きさが変わらない", () => {
  const wrap = decls(topLevel(css), ".world-wrap");

  it("街の絵の枠は 5:3 で、幅いっぱい", () => {
    expect(wrap).toMatch(/aspect-ratio:\s*5\s*\/\s*3/);
    expect(wrap).toMatch(/width:\s*100%/);
  });

  it("枠の最小の高さは 0：先に大きく作られた絵に引っ張られて、5:3 より高くならない", () => {
    expect(wrap).toMatch(/min-height:\s*0(?![.\d])/);
  });
});
