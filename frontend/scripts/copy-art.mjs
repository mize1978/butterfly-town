// 試作素材を ~/outputs から public/art へ複製する（元の素材は読むだけで変更しない）。
// public/art の18ファイルはリポジトリに入れる（2026-12-10 みぜ承認の14ファイルに、固定NPCの3枚を #107 で足した）。素材を差し替えたら scripts/art-manifest.json の SHA-256 も更新する（npm run art:verify で確かめる）。
// 使うのは街の背景（一周できる街「蝶の町、工事中の新道」3000×2098。PNG と軽くした WebP。出どころは TOWN_SRC の1つ上の REPORT.md）と、女の子・アイボリーの歩行シート（横・斜め前・斜め後ろ・正面）と待機姿勢（5方向）、
// 住民 a・b・c の立ち絵3枚（みぜが ChatGPT で作った「バタフライタウンの村人三人組」を1人ずつに分けたもの。出どころ・切り分け方は RES_SRC の1つ上の REPORT.md）。
// 出典は描画試作（feature/walk-ride-spike の render-spike/scripts/copy-art.mjs）と同じで、複製先の名前も同じ。
// 使い方：npm run art   （複製元は DIAG_SRC・FRONT_SRC・RES_SRC・SIDE_SRC・TOWN_SRC・NPC_SRC で変更可）
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const DIAG_SRC = process.env.DIAG_SRC || join(homedir(), "outputs/butterfly-diagonal-walk-02/assets");
const FRONT_SRC = process.env.FRONT_SRC || join(homedir(), "outputs/butterfly-direction-study-01/assets");
const RES_SRC = process.env.RES_SRC || join(homedir(), "outputs/butterfly-residents-trio-01/assets");
const TOWN_SRC = process.env.TOWN_SRC || join(homedir(), "outputs/butterfly-town-loop-map-01/assets");
// 横向きの歩行シート：コマ1・3（跳ねポーズ）を通過ポーズに描き直した版。コマ0・2は元の絵と画素まで同じ（元の素材は ~/outputs/butterfly-art-prototype-02-walk-v2 に残す）。
// 出どころは SIDE_SRC の REPORT.md（1コマずつ生成して合成したもの。生成したモデルの名前だけ未確認）
const SIDE_SRC = process.env.SIDE_SRC || join(homedir(), "outputs/walk-redraw-20261127");
// 固定NPC 3人（#107）の立ち絵：みぜが生成した3枚を、もやを消して切り抜き、背丈をそろえたもの（出どころ・加工は NPC_SRC の1つ上の REPORT.md と process.cjs）
const NPC_SRC = process.env.NPC_SRC || join(homedir(), "outputs/butterfly-fixed-npcs-01/assets");
// 街の絵の上の端の続き（125 の高さ）：街の絵の茂みと空から作ったもの（作り方は NORTH_SRC の1つ上の make.py）
const NORTH_SRC = process.env.NORTH_SRC || join(homedir(), "outputs/butterfly-town-north-01/assets");
const DEST = new URL("../public/art/", import.meta.url).pathname;
// [複製元のフォルダ, 元のファイル名, 複製先の名前, 拡張子（省略すると png）]
const FILES = [
  [TOWN_SRC, "town-loop", "town"], [TOWN_SRC, "town-loop", "town", "webp"], [NORTH_SRC, "town-top", "town-top", "webp"], [SIDE_SRC, "girl-walk-redraw-v2", "girl-walk-base"],
  [DIAG_SRC, "girl-walk-se-base"], [DIAG_SRC, "girl-walk-ne-base"],
  [FRONT_SRC, "girl-walk-s-ivory-6", "girl-walk-s-base"],
  ...["s", "se", "e", "ne", "n"].map((d) => [FRONT_SRC, `girl-idle-${d}-ivory`, `girl-idle-${d}-base`]),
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
