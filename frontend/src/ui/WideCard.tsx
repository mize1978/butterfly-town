// 街の背景（TitleShell）の上に置く、文章の多い画面の幅広のカード（遊び方・規約・結果・着せ替え）。
// 本文だけがカードの中を縦に送られ、下の操作（footer）はいつも見える。本文はキーボードでも送れるようフォーカスできる
import { useEffect, type ReactNode } from "react";

// 低い画面では画面ごと送る。下のボタンへの自動フォーカスで一番下から始まらないよう、開いたときに先頭へ戻す
// （結果画面は、勝敗の見出しへのフォーカスと合わせて自分で戻すので使わない）
export function useStartAtTop() {
  useEffect(() => { window.scrollTo(0, 0); }, []);
}

export function WideCard({ label, footer, children, className = "" }: {
  label: string; // 画面名（本文の読み上げの名前）
  footer?: ReactNode; // 次の操作
  children: ReactNode;
  className?: string;
}) {
  return (
    <main className={`title-card wide-card ${className}`.trim()}>
      <p className="title-brand">Butterfly Town</p>
      <div className="wide-body" role="region" aria-label={label} tabIndex={0}>{children}</div>
      {footer && <div className="wide-foot">{footer}</div>}
    </main>
  );
}
