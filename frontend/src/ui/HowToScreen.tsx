import { useEffect, useState } from "react";
import { fetchTown } from "../api/town";
import { SAVE_NOTICE } from "./save-notice";
import { useStartAtTop, WideCard } from "./WideCard";

// S25 遊び方。内容は Figma の S25 のうち確定している部分と、いま実際にできる操作だけ
// 住民の行動判断（#30）と会話の返事（#32）の方式。true＝実LLM・false＝決まった応答・undefined＝まだ分からない（どちらとも書かない）
const mindLine = (aiDecisions: boolean | undefined, aiConversation = false) =>
  aiDecisions === undefined ? ""
    : aiDecisions && aiConversation ? "この試作版では、住民の行動の判断と、プレイヤーとの会話の返事の両方をAI（実LLM）が行います（「部品のこと」の答えは決まったヒントです）。"
    : aiConversation ? "この試作版では、プレイヤーとの会話の返事はAI（実LLM）が作り、住民の行動の判断は決まった応答です。"
    : aiDecisions ? "この試作版では、住民の行動の判断はAI（実LLM）が行い、プレイヤーとの会話の返事は決まった文です（AIではありません）。"
    : "この試作版では、住民の判断と会話の返事は決まった応答です（AIは未接続）。";

export function HowToBody({ aiDecisions, aiConversation }: { aiDecisions?: boolean; aiConversation?: boolean }) {
  return (
    <>
      <dl className="howto">
        <dt>目標</dt>
        <dd>5日間×朝昼夜＝15時間帯で、街祭りを成功へ導きます。</dd>
        <dt>住民の意思</dt>
        <dd>住民は人格・記憶・目標と、自分が見聞きしたことをもとに行動します。{mindLine(aiDecisions, aiConversation)}</dd>
        <dt>歩く・話す</dt>
        <dd>行きたい場所をタップ（クリック）すると、そこまで歩きます。長押しすると押している方へ歩き続け、離すと止まります。右上の「地図」（PC は M キーでも）で街全体の地図を開き、いまいる場所と修理店・作業台などを確かめられます。住民に近づいてタップすると、話題を選んで話せます。住民との会話は1時間帯に1回までで、時間帯を進めると、また話せます。</dd>
        <dt>時間を進める</dt>
        <dd>「時間帯を進める」を押すと、朝→昼→夜と1つずつ進み、住民が動きます。15の時間帯が終わると、「結果を見る」から祭りの結果と振り返りを見られます。</dd>
        <dt>祭りの準備</dt>
        <dd>住民が自分で「準備をする」と決めて動くと、1人につき1つ進みます。会話やスクーターの修理では増えません。</dd>
        <dt>介入</dt>
        <dd>「介入」から、出来事や情報に働きかけられます（蝶を放つ・1プレイ3回まで）。住民の行動を直接は決められませんが、住民が考えて動くきっかけになります。</dd>
        <dt>メニュー</dt>
        <dd>右上の「メニュー」で一時停止できます。</dd>
      </dl>
      <p className="note">{SAVE_NOTICE}時間帯・住民・記憶・出来事などの街の進行は、再読み込みしても戻ります。歩いた位置は保存されません。</p>
    </>
  );
}

export function HowToScreen({ ongoing = false, onStart, onBack, starting = false }: { ongoing?: boolean; onStart: () => void; onBack: () => void; starting?: boolean }) {
  useStartAtTop();
  // 街に入る前でも方式を書けるよう、地図（小さい）を読んで ai を見る。読めなければ方式は書かない
  const [ai, setAi] = useState<{ decisions?: boolean; conversation?: boolean }>({});
  useEffect(() => {
    const ac = new AbortController();
    fetchTown(ac.signal).then((t) => setAi({ decisions: t.aiDecisions ?? false, conversation: t.aiConversation ?? false })).catch(() => {});
    return () => ac.abort();
  }, []);
  return (
    <WideCard label="遊び方" footer={
        <div className="actions">
          <button type="button" className="btn primary" onClick={onStart} disabled={starting} autoFocus>{starting ? "街を準備しています…" : ongoing ? "続きから遊ぶ →" : "ゲストで始める →"}</button>
          <button type="button" className="btn" onClick={onBack}>トップへ戻る</button>
        </div>
    }>
      <h1 className="lead">小さな一手で、街に変化を</h1>
      <HowToBody aiDecisions={ai.decisions} aiConversation={ai.conversation} />
    </WideCard>
  );
}
