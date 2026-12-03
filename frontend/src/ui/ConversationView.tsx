// S06 住民との会話（試作）。街の上に重ねる「画面下の会話ウィンドウ」として出し、主人公と話し相手は見えたままにする。
// 固定のサンプル会話を「次へ」で1文ずつ出すだけで、AIには接続していない。
// Figma の S06 にある立ち絵・話しかける内容の入力欄・送信、時間の消費、特殊介入は今回は作らない。
// 同じウィンドウで、スクーター修理の固定の返答（S09）と部品を調べたときの文（S10）も出す。最後の文で操作を1つ添えられる。
// 開いている間、背後の街は止まっている（描画と街の状態はそのまま残し、閉じたら同じ位置・同じカメラから続ける）
import { useEffect, useRef, useState } from "react";
import type { SampleLine } from "../game/sample-resident";
import { dialogKeys } from "./dialog";

type Props = {
  title: string; // 見出し（読み上げ用。スマホでは見た目上は隠す）
  speaker: string; // 話し手の名札
  badge: string;
  lines: readonly SampleLine[];
  action?: { label: string; run: () => void }; // 最後の文で出す操作（依頼を受ける など）
  // 話題の候補（#64）。渡すと、最初に「何について話す？」と候補のボタンを出し、選んだ話題の文を lines の代わりに出す
  topics?: readonly { label: string; lines: readonly SampleLine[] }[];
  onClose: () => void;
};
const ASK: SampleLine = { speaker: "note", text: "何について話す？" };

export function ConversationView({ title, speaker, badge, lines: given, action, topics, onClose }: Props) {
  const [at, setAt] = useState(0); // いま表示している文の番号
  const [topic, setTopic] = useState<number | null>(null); // 選んだ話題（topics を渡したときだけ使う）
  const root = useRef<HTMLDivElement>(null);
  const choosing = !!topics && topic === null;
  const lines = choosing ? [ASK] : topics && topic !== null ? topics[topic].lines : given;
  const line = lines[at];
  const last = at >= lines.length - 1;

  // 開いたときは「次へ」（話題を選ぶときは最初の候補）、最後の文では操作（なければ「閉じる」）にフォーカスを移す（「次へ」が消えてもフォーカスを失わない）
  useEffect(() => {
    root.current?.querySelector<HTMLElement>(choosing ? ".talk-topic" : !last ? ".talk-next" : action ? ".talk-action" : ".talk-close")?.focus();
  }, [choosing, last, action]);

  return (
    <div className="talk-window" role="dialog" aria-modal="true" aria-labelledby="talk-title" aria-describedby="talk-about"
      ref={root} onKeyDown={dialogKeys(root, onClose)}>
      <div className="talk-head">
        <h2 id="talk-title" className="talk-name">{title}</h2>
        <span className="talk-badge">{badge}</span>
        {!choosing && <span className="talk-count" aria-label={`${lines.length}文中${at + 1}文目`}>{at + 1} / {lines.length}</span>}
      </div>
      {/* 名札：話し手の発言は話し手の名前、サンプルの区切りなどの案内は「案内」（住民が話したように見せない） */}
      <p className={line.speaker === "note" ? "talk-text talk-note" : "talk-text"} aria-live="polite">
        <span className="talk-speaker">{line.speaker === "note" ? "案内" : speaker}</span>
        <span className="talk-line">{line.text}</span>
      </p>
      <div className="talk-foot">
        <p className="talk-about" id="talk-about">固定の文を順に表示しています（AIの返答ではなく、記憶・保存にも残りません）</p>
        <div className="talk-buttons">
          {choosing && topics.map((t, i) => (
            <button key={t.label} type="button" className="btn primary talk-topic" onClick={() => { setTopic(i); setAt(0); }}>{t.label}</button>
          ))}
          {!choosing && !last && <button type="button" className="btn primary talk-next" onClick={() => setAt((n) => n + 1)}>次へ →</button>}
          {!choosing && last && action && <button type="button" className="btn primary talk-action" onClick={action.run}>{action.label} →</button>}
          <button type="button" className={`btn talk-close${!choosing && last && !action ? " primary" : ""}`} onClick={onClose}>閉じる</button>
        </div>
      </div>
    </div>
  );
}
