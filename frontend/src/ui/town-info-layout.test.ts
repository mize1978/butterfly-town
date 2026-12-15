// 390px（max-width: 640px）の街の情報（2026-12-16 みぜのパッチ butterfly-mobile.patch）：
// 依頼の札（押すと地図）はいつも見せ、そのほかの情報（街の名前・時間帯と準備・家にいる住民・保存なし）は「街の情報 ▾」に折りたたむ。
// PC は今までどおり全部を並べる。街の名前は「蝶の町（一周の試作）」から「蝶の町」にする。
// jsdom には配置の計算が無いので、town-controls-layout.test.ts と同じく styles.css と TownScreen の組み立てを読んで確かめる
import { describe, expect, it } from "vitest";
import loop from "../../../backend/config/towns/town-loop.json";
import { errandBadge, START, PART_IDS, type Repair } from "../game/errand";
import { LONGEST_ERRAND, longestStatus } from "../game/info-reserve";
import { statusLabel } from "../game/time-slot";

type Fs = { readFileSync(path: URL, encoding: "utf8"): string };
const fs = (globalThis as unknown as { process: { getBuiltinModule(id: "node:fs"): Fs } }).process.getBuiltinModule("node:fs");
const css = fs.readFileSync(new URL("../styles.css", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const tsx = fs.readFileSync(new URL("./TownScreen.tsx", import.meta.url), "utf8");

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
const decls = (block: string, selector: string) =>
  [...block.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter(([, sel]) => sel.split(",").map((s) => s.trim()).includes(selector)).map(([, , body]) => body).join(";");
const narrow = narrowBlocks(css);
const wide = css.replace(/@media[^{]*max-width:\s*640px[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
// 街の情報（.town-info）の組み立て
const info = tsx.slice(tsx.indexOf('className="town-info"'), tsx.indexOf("{!phone && slotBar}"));

describe("街の名前", () => {
  it("「蝶の町」（「一周の試作」を外す）", () => {
    expect(loop.name).toBe("蝶の町");
  });
});

describe("390px：依頼はいつも見せ、そのほかは「街の情報 ▾」に折りたたむ", () => {
  it("スマホだけ「街の情報」の開閉ボタンがあり、開いているかを aria-expanded で伝える", () => {
    expect(info).toMatch(/\{phone && \(\s*<button[^>]*className="town-info-toggle"[^>]*aria-expanded=\{infoOpen\}/);
    expect(info).toContain("街の情報");
  });

  it("街の名前・時間帯と準備・家にいる住民・保存なしの札は、PC か、スマホで開いたときだけ出す", () => {
    const folded = info.slice(info.indexOf("(!phone || infoOpen)"));
    expect(info).toContain("(!phone || infoOpen)");
    for (const part of ['className="town-name"', "statusLabel(playthrough)", "awayLine(r)", "ゲスト・位置と修理は保存なし"]) expect(folded).toContain(part);
  });

  it("依頼の札は折りたたみの外（いつも出す）で、スマホでも押せる。開閉ボタンも押せる大きさ", () => {
    const folded = info.slice(info.indexOf("(!phone || infoOpen)"));
    expect(info).toContain("errand-badge");
    expect(folded).not.toContain("errand-badge");
    expect(decls(narrow, ".town-info .errand-badge")).toMatch(/pointer-events:\s*auto/);
    const toggle = decls(narrow, ".town-info .town-info-toggle");
    expect(toggle).toMatch(/pointer-events:\s*auto/);
    expect(Number(toggle.match(/min-height:\s*(\d+)px/)?.[1] ?? 0)).toBeGreaterThanOrEqual(36);
  });
});

describe("PC：今までどおりの並び", () => {
  it("依頼の札は、街の名前・時間帯などの札の後ろに並ぶ（スマホでは先頭）", () => {
    expect(decls(wide, ".town-info .errand-badge")).toMatch(/order:\s*1/);
    expect(decls(narrow, ".town-info .errand-badge")).toMatch(/order:\s*0/);
  });
});

// PC：依頼の進み具合・時間帯で札が長くなると情報欄が1行から2行へ折り返し、街の絵が小さく・下へずれていた（1280・1440px で 34px）。
// いちばん長くなる中身（見本）を見えないまま同じ場所に重ねて置き、その高さを最初から確保する。
// 幅が足りる画面では見本も1行なので1行のまま、折り返す幅では最初から2行分になる。進み具合が変わっても高さは変わらない
describe("PC：情報欄の高さを、いちばん長い中身の分だけ先に確保する", () => {
  it("いちばん長い依頼の札は、どの進み具合の札よりも短くない", () => {
    const states: Repair[] = [{ ...START }, { ...START, accepted: true }, { ...START, accepted: true, done: true }];
    for (let n = 0; n <= PART_IDS.length; n++) states.push({ ...START, accepted: true, collected: PART_IDS.slice(0, n) });
    for (const r of states) expect(LONGEST_ERRAND.length, errandBadge(r)).toBeGreaterThanOrEqual(errandBadge(r).length);
  });

  it("いちばん長い時間帯の札は、どの時間帯・準備・介入の数よりも短くない", () => {
    const slots = 15;
    for (let t = 0; t < slots; t++) for (const p of [0, 9, 10, 99]) for (let i = 0; i <= 3; i++) {
      const s = statusLabel({ timeIndex: t, timeSlots: slots, festivalProgress: p, interventionsLeft: i });
      expect(longestStatus(slots).length, s).toBeGreaterThanOrEqual(s.length);
    }
  });

  it("PC だけ、見本の情報欄（読み上げない・押せない）を本物と同じ枠に重ねる", () => {
    const slot = tsx.slice(tsx.indexOf('className="town-info-slot"'), tsx.indexOf("{!phone && slotBar}"));
    expect(tsx).toContain('className="town-info-slot"');
    expect(slot).toMatch(/\{!phone && \(\s*<div className="town-info town-info-probe" aria-hidden="true"/);
    expect(slot).toContain('className="town-info"');
    for (const part of ["LONGEST_ERRAND", "longestStatus(", "town.name", "ゲスト・位置と修理は保存なし"]) expect(slot).toContain(part);
  });

  it("見本と本物は同じマス目に重なり、見本は見えない（高さだけ取る）", () => {
    expect(decls(wide, ".town-info-slot")).toMatch(/display:\s*grid/);
    expect(decls(wide, ".town-info-slot > *")).toMatch(/grid-area:\s*1\s*\/\s*1/);
    const probe = decls(wide, ".town-info-probe");
    expect(probe).toMatch(/visibility:\s*hidden/);
    expect(probe).toMatch(/pointer-events:\s*none/);
  });
});
