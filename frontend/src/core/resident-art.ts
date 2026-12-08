// 住民の立ち絵（住民ごとに別の絵）。大きさ・足元は resident-art.json（仮素材の生成 scripts/make-placeholder-art.mjs も同じ値で描く）
import art from "./resident-art.json";
import { WALK_HEIGHT } from "./appearance";

export type ResidentArt = { file: string; canvasSize: readonly [number, number]; footX: number; footY: number; figureH: number };
const TABLE = art.residents as unknown as Record<string, ResidentArt>;

// 住民の key（residents.yml の a・b・c）の絵。知らない key は住民a の絵
export function residentArt(key: string): ResidentArt { return TABLE[key] ?? TABLE.a; }
// 読み込むファイル（a・b・c の順）
export const RESIDENT_ART_FILES = Object.values(TABLE).map((a) => a.file);
// 3人とも同じ倍率（基準の背丈 referenceFigureH を主人公の高さにそろえる）。元の絵の背丈の違いはそのまま残る
export const RESIDENT_SCALE = WALK_HEIGHT / art.referenceFigureH;
export function residentHeight(key: string): number { return residentArt(key).figureH * RESIDENT_SCALE; }
