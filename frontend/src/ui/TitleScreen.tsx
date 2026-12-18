// S01 トップのカード。タイトルと「ゲストで遊ぶ」を中央にまとめる。背景の街の絵・川・右下のボタンは TitleShell。
// 登録・ログイン（#16）はここから。ログイン中は、メールアドレスとログアウトを出す。
// アカウントに保存した街を開く「つづきから」はまだ無いので、押せないボタンは出さない（#40・#41 で作るときに出す）。ゲストの進行中の街があれば、最初のボタンを「続きから遊ぶ」にする（ログインしていても、街はゲストの街のまま）
import type { User } from "../api/auth";
import { BGM_CREDIT } from "../audio/bgm";
import { dayTime } from "../game/time-slot";
import { CONTACT_URL } from "./LegalScreen";
import { SAVE_NOTICE } from "./save-notice";

export function TitleScreen({ ongoing = null, onGuest, onHowTo, onLastResult, onTerms, onPrivacy, starting = false, notices = [], user = null, onRegister, onLogin, onLogout, leaving = false }: {
  ongoing?: { timeIndex: number } | null; // 同じブラウザの進行中の街
  onGuest: () => void; onHowTo: () => void; onLastResult: () => void;
  onTerms?: () => void; onPrivacy?: () => void; // 利用規約・プライバシーポリシー
  user?: User | null; // ログイン中のユーザー
  onRegister?: () => void; onLogin?: () => void; onLogout?: () => void;
  leaving?: boolean; // ログアウトの通信の途中
  starting?: boolean; // 街を始める通信の途中（二度押しさせない）
  notices?: string[]; // 通信の失敗などの案内（街の確認・ログインの確認ごとに1つ）
}) {
  return (
    <main className="title-card">
      <p className="title-brand">Butterfly Town</p>
      <h1 className="title-lead">小さな一手が、<wbr />街の未来を変える。</h1>
      <p className="title-sub">記憶と意思を持つ住民たちと、5日間の街祭りへ。</p>
      {notices.map((n) => <p key={n} className="status error" role="alert">{n}</p>)}
      <button type="button" className="btn primary start" onClick={onGuest} disabled={starting} autoFocus>{starting ? "街を準備しています…" : ongoing ? "続きから遊ぶ →" : "ゲストで遊ぶ →"}</button>
      {ongoing && <p className="title-ongoing">{dayTime(ongoing.timeIndex)}から</p>}
      <button type="button" className="btn ghost" onClick={onHowTo}>遊び方</button>
      <button type="button" className="btn ghost" onClick={onLastResult}>前回の祭りの結果</button>
      <div className="title-account">
        {user ? (
          <>
            <p className="title-signed-in">ログイン中：<span className="email">{user.email}</span></p>
            <button type="button" className="btn small" onClick={onLogout} disabled={leaving}>{leaving ? "ログアウトしています…" : "ログアウト"}</button>
          </>
        ) : (
          <div className="locked">
            <button type="button" className="btn small" onClick={onRegister}>登録する</button>
            <button type="button" className="btn small" onClick={onLogin}>ログイン</button>
          </div>
        )}
        <p className="locked-note">{SAVE_NOTICE}進行中の街へは「続きから遊ぶ」から戻れます。</p>
      </div>
      <nav className="title-legal" aria-label="規約とお問い合わせ">
        <button type="button" className="link" onClick={onTerms}>利用規約</button>
        <button type="button" className="link" onClick={onPrivacy}>プライバシーポリシー</button>
        {CONTACT_URL
          ? <a className="link" href={CONTACT_URL} target="_blank" rel="noopener noreferrer">お問い合わせ</a>
          : <span className="link-off">お問い合わせ（準備中）</span>}
      </nav>
      <details className="locked-note" lang="en" style={{ fontSize: "11px", lineHeight: 1.5 }}>
        <summary style={{ cursor: "pointer" }}>Credits</summary>
<p className="locked-note" lang="en" style={{ fontSize: "11px", lineHeight: 1.5 }}>
              “<a href={BGM_CREDIT.source} target="_blank" rel="noopener noreferrer">{BGM_CREDIT.title}</a>” by {BGM_CREDIT.artist} · incompetech.com<br />
              <a href={BGM_CREDIT.licenseUrl} target="_blank" rel="noopener noreferrer">{BGM_CREDIT.license}</a> · Volume adjusted &amp; format converted
            </p>
      </details>
    </main>
  );
}
