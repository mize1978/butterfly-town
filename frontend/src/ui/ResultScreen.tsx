// 祭りの結果・振り返り・再挑戦（#34）。15の時間帯が終わった街の勝敗（Rails が決めた値）と、
// 蝶を放った介入・時間帯ごとの出来事・住民どうしのやりとり（関係の変化）を出し、初期状態からもう一度遊べるようにする
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { fetchResult, type FestivalResult } from "../api/result";
import { interventionLines, relationshipChanges, timeline, verdict } from "../game/result";
import { Frame } from "./Frame";

type Load = { status: "loading" } | { status: "error"; message: string } | { status: "none" } | { status: "ready"; result: FestivalResult };
// ongoing：同じブラウザに進行中の街がある（トップから結果を開いた場合・#73）。このとき「もう一度遊ぶ」は新しい街を作らず続きになるので、
// 「続きから遊ぶ」として onContinue で進行中の街へ戻す
type Props = { onRetry: () => void; onTitle: () => void; starting: boolean; retryError?: string | null; ongoing?: boolean; onContinue?: () => void };

export function ResultScreen({ onRetry, onTitle, starting, retryError = null, ongoing = false, onContinue }: Props) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoad({ status: "loading" });
    fetchResult()
      .then((result) => { if (alive) setLoad(result ? { status: "ready", result } : { status: "none" }); })
      .catch((e: Error) => { if (alive) setLoad({ status: "error", message: e.message }); });
    return () => { alive = false; };
  }, [attempt]);

  // 開いたとき・読み込み直したとき（#79）：ボタンへ自動でフォーカスすると、390px では下までスクロールして勝敗の見出しが画面外になる。
  // ページの先頭へ戻し、勝敗の見出し（結果が無い・失敗したときはその案内）へ、スクロールさせずにフォーカスする
  const lead = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (load.status === "loading") return;
    window.scrollTo(0, 0);
    lead.current?.focus({ preventScroll: true });
  }, [load.status]);
  const setLead = useCallback((el: HTMLElement | null) => { lead.current = el; }, []); // 毎回作り直さない（作り直すと描画のたびに付け外しされる）

  // 押したときに実際に起きることに合わせて、ボタンの名前と注記を選ぶ
  const next = ongoing && onContinue
    ? { label: "続きから遊ぶ →", onClick: onContinue, note: "進行中の街の続きから遊びます（進行中の街の住民・記憶・介入の回数・祭りの準備はそのままです）。" }
    : load.status === "none"
      ? { label: "ゲストで遊ぶ →", onClick: onRetry, note: null }
      : { label: "もう一度遊ぶ →", onClick: onRetry, note: "もう一度遊ぶと、住民の場所・記憶・介入の回数・祭りの準備は最初の状態から始まります（この街の出来事は引き継ぎません）。" };

  // 押したボタン（#88）：通信中も disabled にしない。disabled にすると、押したボタンからフォーカスが外れて body へ落ち、
  // 失敗したあと理由も押し直す場所も分からなくなる。代わりに aria-disabled で押せないことを伝え、通信中の押下は無視する（二重に送らない）。
  // 失敗の理由はボタンの説明として結びつけ、フォーカスのあるボタンから読めるようにする
  const errorId = useId();
  const actions = (
    <>
    {retryError && <p className="status error" role="alert" id={errorId}>{retryError}</p>}
    <div className="actions">
      <button type="button" className="btn primary" aria-disabled={starting} aria-describedby={retryError ? errorId : undefined}
        onClick={() => { if (!starting) next.onClick(); }}>{starting ? "街を準備しています…" : next.label}</button>
      <button type="button" className="btn" onClick={onTitle} disabled={starting}>トップへ戻る</button>
    </div>
    </>
  );

  return (
    <Frame label="祭りの結果">
      <main className="page result-page">
        {load.status === "loading" && <p className="status" role="status">結果を確かめています…</p>}
        {load.status === "error" && (
          <div className="status error" role="alert" tabIndex={-1} ref={setLead}>
            <p>{load.message}</p>
            <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>もう一度読み込む</button>
          </div>
        )}
        {load.status === "none" && <p className="status" tabIndex={-1} ref={setLead}>終わった街がまだありません。</p>}
        {load.status === "ready" && <ResultBody result={load.result} headingRef={setLead} />}
        {load.status !== "loading" && actions}
        {load.status !== "loading" && next.note && <p className="note">{next.note}</p>}
      </main>
    </Frame>
  );
}

function ResultBody({ result, headingRef }: { result: FestivalResult; headingRef: (el: HTMLElement | null) => void }) {
  const v = verdict(result), mine = interventionLines(result), pairs = relationshipChanges(result), slots = timeline(result);
  return (
    <>
      <header className={`result-verdict ${v.success ? "success" : "failure"}`}>
        <h1 tabIndex={-1} ref={headingRef}>{v.title}</h1>
        <p>{v.detail}・蝶を放った回数 {result.interventionsUsed}</p>
      </header>
      <section className="result-section" aria-labelledby="result-mine">
        <h2 id="result-mine">蝶を放った（介入）</h2>
        {mine.length ? <ul>{mine.map((l, i) => <li key={i}>{l}</li>)}</ul> : <p className="note">この街では介入しませんでした。</p>}
      </section>
      <section className="result-section" aria-labelledby="result-pairs">
        <h2 id="result-pairs">住民どうしのやりとり</h2>
        {pairs.length ? (
          <dl className="result-pairs">
            {pairs.map((p) => (
              <div key={p.pair}>
                <dt>{p.pair}</dt>
                <dd><ul>{p.lines.map((l, i) => <li key={i}>{l}</li>)}</ul></dd>
              </div>
            ))}
          </dl>
        ) : <p className="note">住民どうしのやりとりはありませんでした。</p>}
      </section>
      <section className="result-section" aria-labelledby="result-events">
        <h2 id="result-events">時間帯ごとの出来事</h2>
        {slots.length ? (
          <ul className="result-timeline">
            {slots.map((s) => <li key={s.label}><span className="slot-title">{s.label}</span>{s.lines.join("／")}</li>)}
          </ul>
        ) : <p className="note">出来事はありませんでした。</p>}
      </section>
    </>
  );
}
