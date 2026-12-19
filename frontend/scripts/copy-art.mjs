// 試作素材を ~/outputs から public/art へ複製する（元の素材は読むだけで変更しない）。
// public/art の18ファイルはリポジトリに入れる（2026-12-10 みぜ承認の14ファイルに、固定NPCの3枚を #107 で足した）。素材を差し替えたら scripts/art-manifest.json の SHA-256 も更新する（npm run art:verify で確かめる）。
// 使うのは街の背景（一周できる街「蝶の町、工事中の新道」3000×2098。PNG と軽くした WebP。出どころは TOWN_SRC の1つ上の REPORT.md）と、女の子・アイボリーの歩行シート（横・斜め前・斜め後ろ・正面）と待機姿勢（5方向）の WebP、
// 住民 a・b・c の立ち絵3枚（みぜが ChatGPT で作った「バタフライタウンの村人三人組」を1人ずつに分けたもの。出どころ・切り分け方は RES_SRC の1つ上の REPORT.md）。
// 出典は描画試作（feature/walk-ride-spike の render-spike/scripts/copy-art.mjs）と同じで、複製先の名前も同じ。
// 使い方：npm run art   （複製元は GIRL_SRC・RES_SRC・TOWN_SRC・NORTH_SRC・NPC_SRC で変更可）
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// 主人公の絵9枚：元の PNG を同じ大きさのまま WebP にしたもの（画質95・透過は可逆）。元の PNG の出どころと作り方は GIRL_SRC の1つ上の REPORT.md と make.sh
const GIRL_SRC = process.env.GIRL_SRC || join(homedir(), "outputs/butterfly-girl-webp-01/assets");
const RES_SRC = process.env.RES_SRC || join(homedir(), "outputs/butterfly-residents-trio-01/assets");
const TOWN_SRC = process.env.TOWN_SRC || join(homedir(), "outputs/butterfly-town-loop-map-01/assets");
// 固定NPC 3人（#107）の立ち絵：みぜが生成した3枚を、もやを消して切り抜き、背丈をそろえたもの（出どころ・加工は NPC_SRC の1つ上の REPORT.md と process.cjs）
const NPC_SRC = process.env.NPC_SRC || join(homedir(), "outputs/butterfly-fixed-npcs-01/assets");
// 街の絵の上の端の続き（125 の高さ）：街の絵の茂みと空から作ったもの（作り方は NORTH_SRC の1つ上の make.py）
const NORTH_SRC = process.env.NORTH_SRC || join(homedir(), "outputs/butterfly-town-north-01/assets");
const DEST = new URL("../public/art/", import.meta.url).pathname;
// [複製元のフォルダ, 元のファイル名, 複製先の名前, 拡張子（省略すると png）]
const FILES = [
  [TOWN_SRC, "town-loop", "town"], [TOWN_SRC, "town-loop", "town", "webp"], [NORTH_SRC, "town-top", "town-top", "webp"],
  ...["walk", "walk-se", "walk-ne", "walk-s", "idle-s", "idle-se", "idle-e", "idle-ne", "idle-n"].map((k) => [GIRL_SRC, `girl-${k}-base`, `girl-${k}-base`, "webp"]),
  ...["a", "b", "c"].map((k) => [RES_SRC, `resident-${k}`]),
  ...["mechanic", "baker", "kid"].map((k) => [NPC_SRC, `npc-${k}`])
];
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");

mkdirSync(DEST, { recursive: true });
let bytes = 0;
for (const [dir, f, name = f, ext = "png"] of FILES) {
  const from = join(dir, `${f}.${ext}`), to = join(DEST, `${name}.${ext}`);
  if (!existsSync(from)) { console.error(`見つかりません：${from}`); process.exit(1); }
  copyFileSync(from, to);
  if (sha(from) !== sha(to)) { console.error(`複製の検証に失敗：${f}`); process.exit(1); }
  bytes += readFileSync(to).length;
}
console.log(`${FILES.length}ファイルを複製し、SHA-256の一致を確認しました（合計 ${(bytes / 1048576).toFixed(1)}MB）：${DEST}`);
