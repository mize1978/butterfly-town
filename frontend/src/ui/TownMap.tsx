// 街の全体図（地図）。普段は人物の近くを映して歩き、迷ったときに街全体で「いまここ」と主な場所を確かめる。
// 開いている間は街を止め（人物はその場で止まる）、閉じたら同じ位置から歩き続けられる。
// 出す場所は修理店・作業台・商店・祭りの通り・工事中の出口（game/landmarks.ts）。部品の場所は探す楽しみとして出さない。
// 閉じ方：「閉じる」・Esc・M キー（PC）・地図の外側を押す
import { useEffect, useRef } from "react";
import type { Point, Town } from "../core/world";
import { backgroundUrl } from "../game/art";
import { LANDMARKS, mapPoint } from "../game/landmarks";
import { awayLine, residentMarks, type AwayResident, type PlacedResident } from "../game/residents";
import { dialogKeys } from "./dialog";

// residents：住民の居場所（Rails が決めたいまの時間帯のもの）。街にいる住民は名前付きの印、家など地図の外にいる住民は地図の下に「Ren：家」と書く
// goal：依頼の進み具合から決めた次の行き先（landmarks.ts の nextStop）。その印に「次はここ」を添えて目立たせる
export function TownMap({ town, here, residents, goal = null, onClose }: { town: Town; here: Point; residents?: { onMap: readonly PlacedResident[]; away: readonly AwayResident[] } | null; goal?: string | null; onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => { panel.current?.querySelector<HTMLElement>("button")?.focus(); }, []);
  // M キー・Esc で閉じる。フォーカスが地図の外（帯のボタンなど）にあっても閉じられるよう、ページ全体で受ける
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (e.key === "Escape" || e.key.toLowerCase() === "m") { e.preventDefault(); onClose(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const tabKeys = dialogKeys(panel, () => {}); // Tab は地図の中だけを巡る（Esc はページ全体で受ける）
  const at = (p: Point) => { const m = mapPoint(town, p); return { left: `${m.left}%`, top: `${m.top}%` }; };
  // 札が地図の端で切れないよう、左右の端に近い札は印の内側へ寄せる
  const side = (p: Point) => { const { left } = mapPoint(town, p); return left > 80 ? " edge-r" : left < 20 ? " edge-l" : ""; };

  return (
    <div className="map-layer" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="map-panel" id="town-map" role="dialog" aria-modal="true" aria-labelledby="map-title" ref={panel}
        onKeyDown={tabKeys}>
        <div className="map-head">
          <h2 id="map-title">{town.name}の地図</h2>
          <span className="paused">一時停止中</span>
          <button type="button" className="btn small" onClick={onClose}>閉じる</button>
        </div>
        <div className="map-sheet" style={{ aspectRatio: `${town.size.width} / ${town.size.height}` }}>
          <img src={backgroundUrl(town.background)} alt="" draggable={false} />
          <ul className="map-marks" aria-label="主な場所と住民">
            {LANDMARKS.map((l) => (
              <li key={l.name} className={`map-mark${side(l.at)}${l.name === goal ? " goal" : ""}`} style={at(l.at)}>
                <span>{l.name === goal ? <><em>次はここ</em>{l.name}</> : l.name}</span>
              </li>
            ))}
            {residentMarks(residents?.onMap ?? []).map((m) => (
              <li key={`resident-${m.label}`} className={`map-mark resident${side(m.at)}`} style={at(m.at)}><span>{m.label}</span></li>
            ))}
            <li className={`map-mark here${side(here)}`} style={at(here)} aria-current="location"><span>いまここ</span></li>
          </ul>
        </div>
        {!!residents?.away.length && <p className="map-away">{residents.away.map((r) => <span key={r.key}>{awayLine(r)}</span>)}</p>}
        <p className="map-note">部品の場所は地図に出ません。街を歩いて探してください。</p>
      </div>
    </div>
  );
}
