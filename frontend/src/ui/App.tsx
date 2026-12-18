// 画面の切り替え。Figma「02_提出用・詳細画面と遷移」の S01 トップ → S04 着せ替え → S05 街・徒歩 と、S01 → S25 遊び方 の導線。
// 街（playthrough）は Rails が Cookie でゲストを見分けて持つ（#7）。
//   開いたとき（再読み込みを含む）：GET で進行中の街を確かめ、必ずトップを出す。進行中の街があれば、最初のボタンが「続きから遊ぶ」になる
//   「ゲストで遊ぶ」：POST で街を始める（同じブラウザに進行中の街があれば、作り直さずに続きが返るので、そのまま街へ戻る）
// 登録（S02）・ログイン（S03）・ログアウトは #16。ログインはゲストの街とは別の Cookie で、街の保存・引継ぎ（#40・#41）はまだ無い。
// 保存（S14・S15）はまだ作っていないので、押せないボタンと理由だけを示す
import { useCallback, useEffect, useRef, useState } from "react";
import { fetchCurrentUser, logout, type User } from "../api/auth";
import { fetchPlaythrough, startPlaythrough, type PlaythroughState } from "../api/playthrough";
import type { Intro } from "../game/prologue";
import { AccountCheck } from "./account-check";
import { AuthScreen } from "./AuthScreen";
import { noticeList, setNotice as withNotice, type Notices, type NoticeSource } from "./notices";
import { DressScreen } from "./DressScreen";
import { HowToScreen } from "./HowToScreen";
import { LegalScreen, PRIVACY, TERMS } from "./LegalScreen";
import { TitleScreen } from "./TitleScreen";
import { TitleShell } from "./TitleShell";
import { ResultScreen } from "./ResultScreen";
import { TownScreen } from "./TownScreen";

export type Screen = "checking" | "title" | "howto" | "dress" | "town" | "result" | "register" | "login" | "terms" | "privacy";

export function App() {
  const [screen, setScreen] = useState<Screen>("checking");
  const [playthrough, setPlaythrough] = useState<PlaythroughState | null>(null);
  const [intro, setIntro] = useState<Intro>(null); // 街へ入るときの見せ方：新しい街はプロローグ、続きからは現在の日時
  const introDone = useCallback(() => setIntro(null), []);
  const [notices, setNotices] = useState<Notices>({}); // トップに出す、通信の失敗などの案内（街の確認・ログインの確認ごと）
  const setNotice = useCallback((source: NoticeSource, text: string | null) => setNotices((n) => withNotice(n, source, text)), []);
  const [starting, setStarting] = useState(false);
  const [user, setUser] = useState<User | null>(null); // ログイン中のユーザー（していなければ null）
  const [leaving, setLeaving] = useState(false); // ログアウトの通信の途中
  const accountCheck = useRef(new AccountCheck()); // 開いたときの確認より後に、画面からログイン状態を変えたか

  // 開いたとき：ログインしているかを確かめる（確かめられなくても、ゲストでは遊べるので案内だけ出す）
  useEffect(() => {
    let alive = true;
    const token = accountCheck.current.begin();
    const current = () => alive && accountCheck.current.isCurrent(token); // 返事が来るまでに画面からログイン・ログアウトしていたら使わない
    fetchCurrentUser()
      .then((u) => { if (current()) setUser(u); })
      .catch((e: Error) => { if (current()) setNotice("account", `${e.message}。ゲストでは遊べます。`); });
    return () => { alive = false; };
  }, []);

  const signedIn = useCallback((u: User) => {
    accountCheck.current.changed();
    setUser(u);
    setNotice("account", null);
    setScreen("title");
  }, []);

  const signOut = useCallback(async () => {
    setLeaving(true);
    setNotice("account", null);
    try {
      await logout();
      accountCheck.current.changed();
      setUser(null);
    } catch (e) {
      setNotice("account", `${(e as Error).message}。もう一度お試しください。`);
    } finally {
      setLeaving(false);
    }
  }, []);

  // 開いたとき：進行中の街があるかを確かめてから、トップを出す（街へは自動で移らない）
  useEffect(() => {
    let alive = true;
    fetchPlaythrough()
      .then((state) => {
        if (!alive) return;
        setPlaythrough(state);
        setScreen("title");
      })
      .catch((e: Error) => {
        if (!alive) return;
        setNotice("town", `${e.message}。「ゲストで遊ぶ」を押すと、もう一度つなぎます。`);
        setScreen("title");
      });
    return () => { alive = false; };
  }, []);

  const start = useCallback(async () => {
    setStarting(true);
    setNotice("town", null);
    try {
      const { state, created } = await startPlaythrough();
      setPlaythrough(state);
      setIntro(created ? "new" : "resume");
      setScreen(created ? "dress" : "town"); // 続きからは、着せ替えを挟まずに街へ
    } catch (e) {
      setNotice("town", `${(e as Error).message}。通信を確かめて、もう一度お試しください。`);
      setScreen("title");
    } finally {
      setStarting(false);
    }
  }, []);

  // 結果画面の「もう一度遊ぶ」（#34）：失敗してもトップへ移さず、結果画面に理由を出して、その場で押し直せるようにする
  const [retryError, setRetryError] = useState<string | null>(null);
  const retry = useCallback(async () => {
    setStarting(true);
    setRetryError(null);
    try {
      const { state, created } = await startPlaythrough();
      setPlaythrough(state);
      // 画面が知らない進行中の街があった（別のタブで始めた・開いたときの確認に失敗した）：Rails は作らずにその街を返す。
      // 「もう一度遊ぶ」の表示と違うので黙って進まず、結果画面のまま知らせる（ボタンは「続きから遊ぶ」に変わる・#73）
      if (!created && state.status === "in_progress") setRetryError("進行中の街がありました。「続きから遊ぶ」で、その街へ戻れます。");
      else { setIntro(created ? "new" : "resume"); setScreen("dress"); }
    } catch (e) {
      setRetryError(`${(e as Error).message}。通信を確かめて、もう一度押してください。`);
    } finally {
      setStarting(false);
    }
  }, []);

  // 結果画面の「続きから遊ぶ」（#73）：進行中の街は作り直さない。押したときの状態を Rails から取り直して街へ戻す
  // （画面が覚えている状態は、別のタブなどで進んでいると古いため）。進行中でなくなっていたら、結果画面のまま理由を出す
  const resume = useCallback(async () => {
    setStarting(true);
    setRetryError(null);
    try {
      const state = await fetchPlaythrough();
      setPlaythrough(state);
      if (state?.status === "in_progress") { setIntro("resume"); setScreen("town"); }
      else setRetryError("進行中の街はもうありません。");
    } catch (e) {
      setRetryError(`${(e as Error).message}。通信を確かめて、もう一度押してください。`);
    } finally {
      setStarting(false);
    }
  }, []);

  const ongoing = playthrough?.status === "in_progress" ? playthrough : null;

  switch (screen) {
    case "checking":
      return <TitleShell><main className="title-card"><p className="title-brand">Butterfly Town</p><p className="status" role="status">街を確かめています…</p></main></TitleShell>;
    // 街のほかの画面は全部、同じ TitleShell で包み、街の背景・川・音を途切れさせずにカードだけ替える
    case "title": return <TitleShell><TitleScreen ongoing={ongoing} onGuest={start} onHowTo={() => setScreen("howto")} onLastResult={() => { setRetryError(null); setScreen("result"); }} onTerms={() => setScreen("terms")} onPrivacy={() => setScreen("privacy")} starting={starting} notices={noticeList(notices)}
      user={user} onRegister={() => setScreen("register")} onLogin={() => setScreen("login")} onLogout={signOut} leaving={leaving} /></TitleShell>;
    case "register":
    case "login":
      return <TitleShell><AuthScreen key={screen} mode={screen} onDone={signedIn} onSwitch={setScreen} onBack={() => setScreen("title")} /></TitleShell>;
    case "terms": return <TitleShell><LegalScreen doc={TERMS} onBack={() => setScreen("title")} /></TitleShell>;
    case "privacy": return <TitleShell><LegalScreen doc={PRIVACY} onBack={() => setScreen("title")} /></TitleShell>;
    case "howto": return <TitleShell><HowToScreen ongoing={!!ongoing} onStart={start} onBack={() => setScreen("title")} starting={starting} /></TitleShell>;
    case "dress": return <TitleShell><DressScreen onEnter={() => setScreen("town")} onBack={() => setScreen("title")} /></TitleShell>;
    case "town": return <TownScreen intro={intro} onIntroDone={introDone} playthrough={playthrough} onPlaythroughChange={setPlaythrough} onExitToTitle={() => setScreen("title")} onShowResult={() => setScreen("result")} />;
    // 祭りの結果（#34）。「もう一度遊ぶ」は「ゲストで遊ぶ」と同じ API：終わった街は進行中ではないので、Rails が初期状態の新しい街を作る
    // トップから開いたとき（#73）、同じブラウザに進行中の街があれば「続きから遊ぶ」で、その街へ戻す（新しい街は作らない）
    case "result": return <TitleShell><ResultScreen onRetry={retry} retryError={retryError} onTitle={() => { setRetryError(null); setScreen("title"); }} starting={starting}
      ongoing={!!ongoing} onContinue={resume} /></TitleShell>;
  }
}
