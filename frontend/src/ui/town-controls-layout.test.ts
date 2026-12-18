// 390px（max-width: 640px）で、「時間帯を進める」「介入」が街の絵の上部に重なり、その下の道をタップしても歩けなかった
// （一周の15地点で測ると、右の道・工事中の柵の手前・屋台の間で、道の 5〜7% がボタンの下に入った）。
// スマホでは時間帯の操作を街の絵の外（ヘッダーの下の帯）に置き、街の絵に重ねるのはタップを通す札だけにする。
// jsdom には配置の計算が無いので、styles.css の狭い画面向けの規則と TownScreen の組み立てを読んで確かめる
// （実際の位置は PR に 390px のブラウザで測った値を残す）。
import { describe, expect, it } from "vitest";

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
function decls(block: string, selector: string): string {
  return [...block.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
    .filter(([, sel]) => sel.split(",").map((s) => s.trim()).includes(selector))
    .map(([, , body]) => body).join(";");
}
const narrow = narrowBlocks(css);

describe("390px：時間帯の操作は街の絵の外に置く", () => {
  it("スマホでは、時間帯の操作（時間帯を進める・介入・結果）を、街の絵の上の帯（.town-controls）に入れる", () => {
    expect(tsx).toMatch(/className="town-controls"/);
    // 街の絵に重ねる .town-top には、スマホでは時間帯の操作を入れない
    expect(tsx).toMatch(/!phone && slotBar/);
  });

  it("帯は街の絵に重ねず（絵の上に並ぶ）、高さは決まっている（結果の行が増えても街の絵の大きさが変わらない）", () => {
    const bar = decls(narrow, ".town-controls");
    expect(bar).not.toMatch(/position:\s*absolute/);
    expect(bar).toMatch(/height:\s*var\(--controls-h\)/);
    expect(decls(narrow, ".town-controls .slot-result")).toMatch(/overflow-y:\s*auto/);
  });

  it("街の絵に重ねる札は、帯がある間は帯の下（街の絵の上端）から並べる", () => {
    expect(decls(narrow, ".town-stage:has(.town-controls) .town-top")).toMatch(/top:\s*calc\(var\(--controls-h\)/);
  });
});

// PC：以前、街の絵の大きさを決め打ちの高さから計算していて、情報の札が2段に折り返すと下の「話す」の列が画面の外へ押し出された。
// いまは高さを計算せず、縦に並べて街の絵だけを残りの高さに伸び縮みさせる
describe("PC：情報の札が折り返しても、話すの列は画面に収まる", () => {
  it("画面の高さの中で縦に並べ、縮むのは街の絵だけ", () => {
    expect(decls(css, ".town-frame")).toMatch(/height:\s*100dvh/);
    expect(decls(css, ".town-stage")).toMatch(/flex-direction:\s*column/);
    expect(decls(css, ".world-wrap")).toMatch(/flex:\s*1[^;]*;[\s\S]*min-height:\s*0/);
    for (const c of [".town-top", ".town-actions"]) expect(decls(css, c), c).toMatch(/flex:\s*none/);
  });
});

// 390px：街の情報（.town-info）はタップを街の絵へ通すため押せない設定にしていて、その中の依頼の札
// （「地図で見る」・押すと地図を開く）まで押せなかった。依頼の札だけは押せるようにする
describe("390px：依頼の札（地図で見る）は押せる", () => {
  it("依頼の札は、街の情報の中でも押せる（pointer-events: auto）", () => {
    expect(decls(narrow, ".town-info .errand-badge")).toMatch(/pointer-events:\s*auto/);
  });
});
