// 背景（街全体の絵）のファイル。完成の絵は軽くした WebP を使い、元の PNG は public/art に残す（URL に ?bg=png を付けると PNG で見比べられる）。
// WebP が無いとき（ビルド時の仮素材）は PNG（vite.config.ts の __BG_EXT__）
// 街の描画（Phaser）と全体図（地図）で同じファイルを使う
export const ART_BASE = "art/";
declare const __BG_EXT__: "webp" | "png";
const BUILT_EXT: "webp" | "png" = typeof __BG_EXT__ === "undefined" ? "webp" : __BG_EXT__;
export const BG_EXT = new URLSearchParams(typeof window === "undefined" ? "" : window.location.search).get("bg") === "png" ? "png" : BUILT_EXT;
export const backgroundUrl = (name: string) => `${ART_BASE}${name}.${BG_EXT}`;
// 主人公の絵（歩行シートと待機姿勢）も軽くした WebP。大きさは元の PNG と同じ。仮素材のときは背景と同じく PNG
export const SPRITE_EXT = BUILT_EXT;
export const spriteUrl = (name: string) => `${ART_BASE}${name}.${SPRITE_EXT}`;
