// 完成素材（18ファイル。固定NPCの3枚を足した・#107）はリポジトリに入れ、本番のイメージは完成素材のまま作る（2026-12-10 みぜ承認）。
// 以前は public/art が .gitignore 済みで、GitHub から作る Render のビルドでは仮素材に置き換わっていた。
// ここでは、18ファイルがリポジトリ（チェックアウトした場所）にあって SHA-256 が一覧と一致すること、
// Dockerfile が仮素材で埋めずに一致の確認（art:verify）を通してからビルドすることを確かめる。
import { describe, expect, it } from "vitest";

type Fs = { readFileSync(path: URL, encoding?: "utf8"): string & Uint8Array; existsSync(path: URL): boolean };
type Crypto = { createHash(alg: "sha256"): { update(b: Uint8Array): { digest(enc: "hex"): string } } };
const proc = (globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }).process;
const fs = proc.getBuiltinModule("node:fs") as Fs;
const { createHash } = proc.getBuiltinModule("node:crypto") as Crypto;
const manifest = JSON.parse(fs.readFileSync(new URL("../scripts/art-manifest.json", import.meta.url), "utf8")) as Record<string, { sha256: string }>;
const dockerfile = fs.readFileSync(new URL("../../Dockerfile", import.meta.url), "utf8");
const gitignore = fs.readFileSync(new URL("../.gitignore", import.meta.url), "utf8");

describe("完成素材をリポジトリから使う", () => {
  it("一覧は18ファイル（街の PNG と WebP・上の端の続き・歩行シート4枚・待機5枚・住民3人・固定NPC3人）", () => {
    expect(Object.keys(manifest)).toHaveLength(18);
  });
  it.each(Object.entries(manifest))("%s がリポジトリにあり、SHA-256 が一致する", (name, { sha256 }) => {
    const p = new URL(`../public/art/${name}`, import.meta.url);
    expect(fs.existsSync(p)).toBe(true);
    expect(createHash("sha256").update(fs.readFileSync(p)).digest("hex")).toBe(sha256);
  });
  it("public/art を .gitignore で外していない", () => {
    expect(gitignore.split("\n").map((l) => l.trim())).not.toContain("public/art/");
  });
  it("Dockerfile は仮素材で埋めず、完成素材の一致を確かめてからビルドする", () => {
    const run = dockerfile.split("\n").filter((l) => /^\s*RUN\b/.test(l)).join("\n");
    expect(run).toMatch(/npm run art:verify && npm run build/);
    expect(run).not.toMatch(/art:placeholder/);
  });
});
