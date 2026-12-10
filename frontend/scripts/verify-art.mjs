// 完成素材（public/art の14ファイル）が art-manifest.json の SHA-256 と一致するか確かめる。
// 1つでも無い・違う場合は失敗する。本番のイメージ（Dockerfile）はこれを通ってからビルドするので、
// 完成素材が欠けたまま仮素材で本番に出ることはない。
// 使い方：npm run art:verify
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

const dir = new URL("../public/art/", import.meta.url);
const manifest = JSON.parse(readFileSync(new URL("./art-manifest.json", import.meta.url), "utf8"));
const bad = [];
for (const [name, { sha256 }] of Object.entries(manifest)) {
  const p = new URL(name, dir);
  if (!existsSync(p)) bad.push(`無い：${name}`);
  else if (createHash("sha256").update(readFileSync(p)).digest("hex") !== sha256) bad.push(`違う：${name}`);
}
if (bad.length) { console.error(`完成素材が一致しません（${bad.length}件）\n${bad.join("\n")}`); process.exit(1); }
console.log(`完成素材 ${Object.keys(manifest).length} ファイルが SHA-256 で一致しました`);
