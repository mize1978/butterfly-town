import { Frame } from "./Frame";
import { SAVE_NOTICE } from "./save-notice";

// S25 遊び方。内容は Figma の S25 のうち確定している部分と、いま実際にできる操作だけ
export function HowToBody() {
  return (
    <>
      <dl className="howto">
        <dt>目標</dt>
        <dd>5日間×朝昼夜＝15時間帯で、街祭りを成功へ導きます。</dd>
        <dt>住民の意思</dt>
        <dd>住民は人格・記憶・目標と、自分が見聞きしたことをもとに行動します。この試作版では、住民の判断と会話の返事は決まった応答です（AIは未接続）。</dd>
        <dt>歩く・話す</dt>
        <dd>行きたい場所をタップ（クリック）すると、そこまで歩きます。長押しすると押している方へ歩き続け、離すと止まります。右上の「地図」（PC は M キーでも）で街全体の地図を開き、いまいる場所と修理店・作業台などを確かめられます。住民に近づいてタップすると、話題を選んで話せます。住民との会話は1時間帯に1回までで、時間帯を進めると、また話せます。</dd>
        <dt>時間を進める</dt>
        <dd>「時間帯を進める」を押すと、朝→昼→夜と1つずつ進み、住民が動きます。15の時間帯が終わると、「結果を見る」から祭りの結果と振り返りを見られます。</dd>
        <dt>介入</dt>
        <dd>「介入」から、出来事や情報に働きかけられます（蝶を放つ・1プレイ3回まで）。住民の行動を直接は決められません。</dd>
        <dt>メニュー</dt>
        <dd>右上の「メニュー」で一時停止できます。</dd>
      </dl>
      <p className="note">{SAVE_NOTICE}時間帯・住民・記憶・出来事などの街の進行は、再読み込みしても戻ります。歩いた位置は保存されません。</p>
    </>
  );
}

export function HowToScreen({ onStart, onBack, starting = false }: { onStart: () => void; onBack: () => void; starting?: boolean }) {
  return (
    <Frame label="遊び方">
      <main className="page">
        <h1 className="lead">小さな一手で、街に変化を</h1>
        <HowToBody />
        <div className="actions">
          <button type="button" className="btn primary" onClick={onStart} disabled={starting} autoFocus>{starting ? "街を準備しています…" : "ゲストで始める →"}</button>
          <button type="button" className="btn" onClick={onBack}>トップへ戻る</button>
        </div>
      </main>
    </Frame>
  );
}
