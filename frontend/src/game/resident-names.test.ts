// AI 住民の表示名：内部の key（a・b・c）はそのまま、プレイヤーに見える名前だけ a＝Ren・b＝Tetsu・c＝Yuki にそろえる。
// 名札・会話・介入・出来事・結果・振り返りはすべて residentName を通すので、ここで決めた名前だけが画面に出る。
// 固定NPC（ルカ・ミント・ソラ）は名前を変えない。ソラのセリフで2人を呼ぶときは「ミントさん」「ルカさん」
import { describe, expect, it } from "vitest";
import { describeEvent } from "./time-slot";
import { FACTS, residentOptions } from "./intervention";
import { LUKA, MINT, SORA } from "./fixed-npcs";
import { RESIDENT_NAMES, residentName } from "./residents";

type Fs = { readFileSync(path: URL, encoding: "utf8"): string; readdirSync(path: URL): string[]; statSync(path: URL): { isDirectory(): boolean } };
const fs = (globalThis as unknown as { process: { getBuiltinModule(id: "node:fs"): Fs } }).process.getBuiltinModule("node:fs");
const SRC = new URL("../", import.meta.url); // frontend/src/
const files = (dir: URL): URL[] =>
  fs.readdirSync(dir).flatMap((n) => {
    const p = new URL(n, dir);
    return fs.statSync(p).isDirectory() ? files(new URL(n + "/", dir)) : /\.(ts|tsx)$/.test(n) && !/\.test\./.test(n) ? [p] : [];
  });

describe("AI 住民の表示名", () => {
  it("内部の key は a・b・c のまま、表示名は a＝Ren・b＝Tetsu・c＝Yuki", () => {
    expect(RESIDENT_NAMES).toEqual({ a: "Ren", b: "Tetsu", c: "Yuki" });
    expect(["a", "b", "c"].map(residentName)).toEqual(["Ren", "Tetsu", "Yuki"]);
  });

  it("Rails の住民の定義（config/residents.yml の name）と同じ名前", () => {
    const yml = fs.readFileSync(new URL("../../backend/config/residents.yml", SRC), "utf8");
    const names = Object.fromEntries([...yml.matchAll(/- key: (\w+)\n\s+name: (\S+)/g)].map((m) => [m[1], m[2]]));
    expect(names).toEqual(RESIDENT_NAMES);
  });

  it("介入：「だれに」の選択肢は表示名、「なにを」の事実の文も A・B・C ではなく名前で書く", () => {
    expect(residentOptions.map((o) => [o.key, o.label])).toEqual([["a", "Ren"], ["b", "Tetsu"], ["c", "Yuki"]]);
    expect(FACTS.map((f) => f.label)).toEqual(["Tetsuは昨年の準備に参加しなかった", "Tetsuは急な家族の用事で準備に参加できなかった"]);
  });

  it("出来事：住民の家は「Renの家」のように名前で書く", () => {
    expect(describeEvent({ kind: "moved", actorKey: "a", targetKey: null, factKey: null, moveTo: "home_b" })).toBe("RenがTetsuの家へ向かうことにした");
  });

  it("画面のコードで「住民a」の形の名前を組み立てない（表示名は residentName だけが決める）", () => {
    const hits = files(SRC).flatMap((p) => fs.readFileSync(p, "utf8").split("\n")
      .filter((l) => !/^\s*(\/\/|\*|\{\/\*)/.test(l) && /住民\$\{|住民\{|["'`>]住民[abc]/.test(l)).map((l) => `${p.pathname.split("/src/")[1]}: ${l.trim()}`));
    expect(hits).toEqual([]);
  });

  it("固定NPC はルカ・ミント・ソラのまま。ソラのセリフで2人を呼ぶときは「ミントさん」「ルカさん」", () => {
    expect([LUKA.name, MINT.name, SORA.name]).toEqual(["ルカ", "ミント", "ソラ"]);
    for (const l of SORA.lines) expect(l.text.replace(/(ミント|ルカ)さん/g, "")).not.toMatch(/ミント|ルカ/);
  });
});
