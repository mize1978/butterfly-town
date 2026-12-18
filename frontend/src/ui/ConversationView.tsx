// S06 住民との会話（試作）。街の上に重ねる「画面下の会話ウィンドウ」として出し、主人公と話し相手は見えたままにする。
// 固定のサンプル会話を「次へ」で1文ずつ出すだけで、AIには接続していない。
// Figma の S06 にある立ち絵・話しかける内容の入力欄・送信、時間の消費、特殊介入は今回は作らない。
// 同じウィンドウで、スクーター修理の固定の返答（S09）と部品を調べたときの文（S10）も出す。最後の文で操作を1つ添えられる。
// 開いている間、背後の街は止まっている（描画と街の状態はそのまま残し、閉じたら同じ位置・同じカメラから続ける）
// 住民との会話（#32）では、話題を選ぶと Rails に送り、返事が届くまで「考えています…」を出す（load）。押せない話題には理由を出す
import { useEffect, useRef, useState } from "react";
import type { SampleLine } from "../game/sample-resident";
import { dialogKeys } from "./dialog";

type Props = {
  title: string; // 見出し（読み上げ用。スマホでは見た目上は隠す）
  speaker: string; // 話し手の名札
  badge: string;
  lines: readonly SampleLine[];
  action?: { label: string; run: () => void }; // 最後の文で出す操作（依頼を受ける など）
  // 話題の候補（#64・#32）。渡すと、最初に「何について話す？」と候補のボタンを出し、選んだ話題の文を lines の代わりに出す。
  // lines：決まった文。load：選んだときに文を取りに行く（届くまで「考えています…」）。disabled：押せない理由
  topics?: readonly Topic[];
  about?: string; // 下に添える説明（何を表示しているか）
  onClose: () => void;
};
export type Topic = { label: string; lines?: readonly SampleLine[]; load?: () => Promise<readonly SampleLine[]>; disabled?: string | null };
const ASK = "何について話す？";
const THINKING: readonly SampleLine[] = [{ speaker: "note", text: "考えています…" }];
const ABOUT = "固定の文を順に表示しています（AIの返答ではなく、記憶・保存にも残りません）";

export function ConversationView({ title, speaker, badge, lines: given, action, topics, about = ABOUT, onClose }: Props) {
  const [at, setAt] = useState(0); // いま表示している文の番号
  const [topic, setTopic] = useState<number | null>(null); // 選んだ話題（topics を渡したときだけ使う）
  const [loaded, setLoaded] = useState<readonly SampleLine[] | null>(null); // load で取りに行った文（届くまでは null）
  const root = useRef<HTMLDivElement>(null);
  const alive = useRef(true);
  // 閉じた後に届いた返事は使わない（開発時の StrictMode は付け外しを2回するので、付けるたびに戻す）
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const choosing = !!topics && topic === null;
  const blocked = topics?.find((t) => t.disabled)?.disabled;
  const chosen = topics && topic !== null ? topics[topic] : null;
  const lines: readonly SampleLine[] = choosing ? [{ speaker: "note", text: blocked ? `${ASK}（${blocked}）` : ASK }]
    : chosen ? (chosen.load ? loaded ?? THINKING : chosen.lines ?? []) : given;
  const choose = (i: number) => {
    setTopic(i);
    setAt(0);
    const load = topics![i].load;
    if (!load) return;
    setLoaded(null);
    void load().then((l) => { if (alive.current) setLoaded(l); });
  };
  // パネルの外を押したら閉じる。外で押し始めたときだけ（会話は住民を押した瞬間に開くので、その指を離した click では閉じない）。
  // AI の返事を待つ間は閉じない：うっかり外を押して、1時間帯に1回の返事を見ないまま終わらせないため（「閉じる」と Esc は使える）
  const waiting = !!chosen?.load && loaded === null;
  const pressedOutside = useRef(false);
  const line = lines[at];
  const last = at >= lines.length - 1;

  // 開いたときは「次へ」（話題を選ぶときは最初の候補）、最後の文では操作（なければ「閉じる」）にフォーカスを移す（「次へ」が消えてもフォーカスを失わない）
  useEffect(() => {
    root.current?.querySelector<HTMLElement>(choosing ? ".talk-topic:not(:disabled), .talk-close" : !last ? ".talk-next" : action ? ".talk-action" : ".talk-close")?.focus();
  }, [choosing, last, action]);

  return (
    <>
    {/* パネルの外を覆う透明な板。押した操作はここで受け取り、街の絵には届かない（歩かない）。mousedown を止めて、フォーカスはパネルに残す */}
    <div className="talk-outside" aria-hidden="true" onPointerDown={() => { pressedOutside.current = true; }} onMouseDown={(e) => e.preventDefault()}
      onClick={() => { const own = pressedOutside.current; pressedOutside.current = false; if (own && !waiting) onClose(); }} />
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
        <p className="talk-about" id="talk-about">{about}</p>
        <div className="talk-buttons">
          {choosing && topics.map((t, i) => (
            <button key={t.label} type="button" className="btn primary talk-topic" disabled={!!t.disabled} onClick={() => choose(i)}>{t.label}</button>
          ))}
          {!choosing && !last && <button type="button" className="btn primary talk-next" onClick={() => setAt((n) => n + 1)}>次へ →</button>}
          {!choosing && last && action && <button type="button" className="btn primary talk-action" onClick={action.run}>{action.label} →</button>}
          <button type="button" className={`btn talk-close${!choosing && last && !action ? " primary" : ""}`} onClick={onClose}>閉じる</button>
        </div>
      </div>
    </div>
    </>
  );
}
