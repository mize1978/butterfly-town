// PC の情報欄の「いちばん長い中身」（見本）。TownScreen はこれを見えないまま本物と同じ枠に重ね、その高さを最初から確保する。
// 依頼の進み具合・時間帯で札が長くなっても情報欄が折り返さず、街の絵の大きさ・位置が変わらないようにする
import type { Town } from "../core/world";
import { errandBadge, PART_IDS, START } from "./errand";
import { statusLabel } from "./time-slot";

// 依頼の札：部品を全部集めたとき（「・店の左の作業台へ」が付く）がいちばん長い
export const LONGEST_ERRAND = errandBadge({ ...START, accepted: true, collected: PART_IDS });

// 時間帯の札：時間帯は最後、祭りの準備は2桁、介入は残りの最大（3）
export const longestStatus = (timeSlots: number, successProgress?: number) => statusLabel({ timeIndex: timeSlots - 1, timeSlots, festivalProgress: 99, successProgress, interventionsLeft: 3 });

// 家にいる住民の札の行き先：場所の名前のうちいちばん長いもの
export const longestWhere = (town: Town) => [...Object.values(town.places).map((p) => p.name), ...Object.values(town.offstage)]
  .reduce((a, b) => (b.length > a.length ? b : a), "");
