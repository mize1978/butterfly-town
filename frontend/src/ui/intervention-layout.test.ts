// #85：幅の狭い画面（max-width: 640px）で、介入のパネルが画面の右へはみ出さないこと。
// jsdom には配置の計算が無いので、styles.css の狭い画面向けの規則を読んで確かめる（実際の位置は PR に 390px のブラウザで測った値を残す）。
// はみ出しの原因は3つ：①パネルが「介入」ボタンの左端（街の上部の途中）を起点にしている ②最小幅 300px ③「なにを」の選択欄が一番長い選択肢の幅まで広がる
import { describe, expect, it } from "vitest";

// vitest は CSS の import を空にするので、ファイルを直接読む（画面の型に Node の型を足さないよう、必要な形だけ書く）
type Fs = { readFileSync(path: URL, encoding: "utf8"): string };
const fs = (globalThis as unknown as { process: { getBuiltinModule(id: "node:fs"): Fs } }).process.getBuiltinModule("node:fs");
// コメントはセレクタの一部に読まれてしまうので、先に取り除く
const css = fs.readFileSync(new URL("../styles.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

// 狭い画面向けの @media ブロックの中身をすべて集める
function narrowBlocks(src: string): string {
  const out: string[] = [];
  const re = /@media[^{]*max-width:\s*640px[^{]*\{/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    let depth = 1, i = re.lastIndex;
    for (; i < src.length && depth > 0; i++) { if (src[i] === "{") depth++; else if (src[i] === "}") depth--; }
    out.push(src.slice(re.lastIndex, i - 1));
  }
  return out.join("\n");
}

// セレクタがちょうど一致する規則の宣言をまとめて返す
function decls(block: string, selector: string): string {
  return [...block.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, sel]) => sel.split(",").map((s) => s.trim()).includes(selector))
    .map(([, , body]) => body).join(";");
}

const narrow = narrowBlocks(css);

describe("狭い画面での介入のパネル（#85）", () => {
  it("パネルの起点を「介入」ボタンではなく、街の上部（画面の左右8pxの内側）にする", () => {
    expect(decls(narrow, ".intervention")).toMatch(/position:\s*static/);
    const panel = decls(narrow, ".intervention-panel");
    expect(panel).toMatch(/left:\s*0/);
    expect(panel).toMatch(/right:\s*0/);
  });

  it("パネルに画面より広い最小幅を残さない", () => {
    expect(decls(narrow, ".intervention-panel")).toMatch(/min-width:\s*0/);
  });

  it("選択欄はパネルの幅に収める（長い選択肢でも広がらない）", () => {
    expect(decls(narrow, ".intervention-panel select")).toMatch(/max-width:\s*100%/);
  });
});
