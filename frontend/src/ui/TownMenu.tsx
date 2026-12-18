// 街のメニュー（S05 の「記録・着せ替え・保存・中断」などの入口をまとめたもの）。開いている間、街は止まっている。
// いまゲストで使えるのは「街へ戻る」「遊び方」「保存・中断（案内だけ）」「トップへ戻る」。記録・着せ替え・アカウントへの保存は未実装なので、押せない理由を示す。
// アカウント設定（S33）はログイン中だけの項目なので、ゲストには出さない
import { useEffect, useRef, useState } from "react";
import { dialogKeys } from "./dialog";
import { Locked } from "./Frame";
import { HowToBody } from "./HowToScreen";
import { BGM_CREDIT } from "../audio/bgm";
import { SAVE_NOTICE } from "./save-notice";
import { SoundButton } from "./SoundButton";

type View = "main" | "howto" | "save" | "leave";

export function TownMenu({ onClose, onExitToTitle, aiDecisions, aiConversation }: { onClose: () => void; onExitToTitle: () => void; aiDecisions?: boolean; aiConversation?: boolean }) {
  const [view, setView] = useState<View>("main");
  const panel = useRef<HTMLDivElement>(null);

  // 開いたとき・中身が変わったときは、最初の操作にフォーカスを移す
  useEffect(() => { panel.current?.querySelector<HTMLElement>("button:not([disabled])")?.focus(); }, [view]);

  // Esc で閉じる（項目の中にいるときはメニューの最初へ戻る）。Tab はメニューの中だけを巡る
  const onKeyDown = dialogKeys(panel, () => (view === "main" ? onClose() : setView("main")));

  const back = <button type="button" className="btn" onClick={() => setView("main")}>メニューへ戻る</button>;
  const title = { main: "メニュー", howto: "遊び方", save: "保存・中断", leave: "トップへ戻る" }[view];

  return (
    <div className="menu-layer" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="menu-panel" id="town-menu" role="dialog" aria-modal="true" aria-labelledby="menu-title" ref={panel} onKeyDown={onKeyDown}>
        <div className="menu-head">
          <h2 id="menu-title">{title}</h2>
          <span className="paused">一時停止中</span>
        </div>

        {view === "main" && (
          <>
            <button type="button" className="btn primary wide" onClick={onClose}>街へ戻る</button>
            <button type="button" className="btn wide" onClick={() => setView("howto")}>遊び方</button>
            <button type="button" className="btn wide" onClick={() => setView("save")}>保存・中断</button>
            <SoundButton className="btn wide" />
            <p className="locked-note" lang="en" style={{ fontSize: "11px", lineHeight: 1.5 }}>
              “<a href={BGM_CREDIT.source} target="_blank" rel="noopener noreferrer">{BGM_CREDIT.title}</a>” by {BGM_CREDIT.artist} · incompetech.com<br />
              <a href={BGM_CREDIT.licenseUrl} target="_blank" rel="noopener noreferrer">{BGM_CREDIT.license}</a> · Volume adjusted &amp; format converted
            </p>
            <Locked labels={["記録", "着せ替え"]} note="試作版：記録・着せ替えは準備中です" />
            <button type="button" className="btn wide" onClick={() => setView("leave")}>トップへ戻る</button>
          </>
        )}

        {view === "howto" && (<><HowToBody aiDecisions={aiDecisions} aiConversation={aiConversation} />{back}</>)}

        {view === "save" && (
          <>
            <p className="lead-s">街の進み具合は、自動で残ります</p>
            <p>{SAVE_NOTICE}歩いた位置は保存されません。</p>
            <Locked labels={["登録して保存へ", "ログインして保存へ"]} note="試作版：アカウントへの街の引き継ぎは準備中です（登録・ログインはトップからできます）" />
            <button type="button" className="btn primary wide" onClick={onClose}>今は登録せず、街へ戻る</button>
            {back}
          </>
        )}

        {view === "leave" && (
          <>
            <p className="lead-s">トップへ戻りますか？</p>
            <p>{SAVE_NOTICE}歩いた位置は保存されないため、次に街へ入ると最初の場所に立っています。</p>
            <button type="button" className="btn primary wide" onClick={onExitToTitle}>トップへ戻る</button>
            <button type="button" className="btn wide" onClick={() => setView("main")}>キャンセル</button>
          </>
        )}
      </div>
    </div>
  );
}
