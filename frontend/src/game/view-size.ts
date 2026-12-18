// スマホで街を映す大きさ。PC の 1100×660 を縮めて並べるのではなく、街の画面の枠（ヘッダーの下の残り）と同じ形で映す。
// 拡大率は「最低でもこの範囲は見える」大きさから決める。縦画面では横 440 が、横画面では縦 400 が基準になり、
// 絵は縦横同じ倍率なので引き伸ばさない。最低範囲は、もとの 440×400 を PC と同じく 1.25 倍（倍率 80%）に広げた（2026-12-11）
import { VIEW_SIZE, VIEW_WIDEN, type ViewSize } from "../core/camera";
import type { Point, Town } from "../core/world";
import { WALK_HEIGHT } from "../core/appearance";

export const PHONE_MIN_VIEW = { w: 440 * VIEW_WIDEN, h: 400 * VIEW_WIDEN } as const;
// 住民の名札・店の看板の文字と余白（街の座標）。映す範囲を広げた分だけ大きくして、画面の上では広げる前と同じ大きさにする。
// スマホ：15px・余白 8×2、PC：22px・余白 10×4（どちらも広げる前の値）
export function tagStyle(compact: boolean): { font: number; padX: number; padY: number } {
  const [font, padX, padY] = compact ? [15, 8, 2] : [22, 10, 4];
  return { font: font * VIEW_WIDEN, padX: padX * VIEW_WIDEN, padY: padY * VIEW_WIDEN };
}

// スマホとして扱う画面（CSS の街画面の切り替えと同じ条件）
export const PHONE_QUERY = "(max-width: 640px), (max-height: 480px)";

export function phoneViewSize(hostW: number, hostH: number, town: Town): ViewSize {
  return viewFor(hostW, hostH, town, PHONE_MIN_VIEW);
}

// PC：枠は画面の幅と残りの高さいっぱい。1375×825（camera.ts の VIEW_SIZE）を最低範囲にして、枠と同じ形に広げて映す
// （横長の画面では高さ 825 のまま、左右に見える範囲が増える）
export const desktopViewSize = (hostW: number, hostH: number, town: Town): ViewSize => viewFor(hostW, hostH, town, VIEW_SIZE);

function viewFor(hostW: number, hostH: number, town: Town, min: ViewSize): ViewSize {
  if (hostW <= 0 || hostH <= 0) return { w: min.w, h: min.h };
  // 1画面の点あたり、街の絵を何点映すか。どちらの向きでも最低範囲を満たす大きい方を取る
  let k = Math.max(min.w / hostW, min.h / hostH);
  // 街より大きくは映せないので、はみ出す場合は形を保ったまま縮める
  k = Math.min(k, town.size.width / hostW, town.size.height / hostH);
  return { w: Math.round(hostW * k), h: Math.round(hostH * k) };
}

// スマホでは、街の絵の上に情報欄（時間帯・介入のボタンなど）を重ねている。名札がその下に隠れるなら、
// 名札の上端が情報欄の下端より少し下に来るまで下げる（#70）。y は名札の下端、tagH は名札の高さ、
// hudBottom は情報欄の下端（どれも街の座標）。floor より下には下げない（店先の絵に重ねすぎない）
export const HUD_GAP = 6;
export function tagBelowHud(y: number, tagH: number, hudBottom: number, floor: number): number {
  return Math.min(Math.max(y, hudBottom + HUD_GAP + tagH), Math.max(y, floor));
}

// 住民の名札（下端）の位置。いつもは頭の上（足元から WALK_HEIGHT + RESIDENT_TAG_GAP 上）。
// スマホで情報欄にかかるなら、店の看板と同じように情報欄の下まで下げる。下げるのは胸の高さ（足元から RESIDENT_TAG_FLOOR 上）まで
export const RESIDENT_TAG_GAP = 12;
export const RESIDENT_TAG_FLOOR = 100;
export function residentTagY(foot: Point, tagH: number, hudBottom: number): number {
  return tagBelowHud(foot.y - WALK_HEIGHT - RESIDENT_TAG_GAP, tagH, hudBottom, foot.y - RESIDENT_TAG_FLOOR);
}
