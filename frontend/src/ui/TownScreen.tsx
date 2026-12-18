// S05 街・徒歩。街の地図を Rails API から受け取り、Phaser で描く。
// 街の上に重ねる画面はメニュー・地図（全体図）・住民との会話（S06・固定サンプル）・スクーター修理（S09・固定の返答）・部品の発見（S10）・
// 作業台（S11 修理パズル）で、同時には開かない（どれか1つの状態として持つ）。依頼と修理の進み具合は Session が持ち、保存しない。
// 開いている間は街を止め（人物はその場で止まり、押しても歩かない）、閉じたら同じ位置・同じカメラから続ける。
// 描画（Phaser）と街の状態（Session）は、重ねる画面の開閉で作り直さない
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import type { PlaythroughState } from "../api/playthrough";
import type { TimeSlot, TimeSlotEvent } from "../api/time-slot";
import { butterflyTarget } from "../game/butterfly";
import { sendConversation } from "../api/conversation";
import { answerLines, talkTopics } from "../game/talk";
import { InterventionRequestId } from "../game/intervention";
import { fetchTown } from "../api/town";
import type { Town } from "../core/world";
import { Session } from "../game/session";
import { accept, BENCH, benchNote, canAskAboutParts, canUseBench, collect, errandBadge, isNpcSpot, isResidentSpot, partHint, START, partFind, partOfSpot, PARTS, residentSpotId, SHOP, shopReply, type NpcSpotId, type PartSpotId, type Repair, type ResidentSpotId, type SpotId } from "../game/errand";
import { LUKA, TALKING_NPCS, talkingNpc } from "../game/fixed-npcs";
import { awayLine, placeResidents, residentName, talkLabels } from "../game/residents";
import { LONGEST_ERRAND, longestStatus, longestWhere } from "../game/info-reserve";
import { RepairBench } from "./RepairBench";
import { RepairBenchTouch } from "./RepairBenchTouch";

// 作業台の比べ方：URL に ?bench=new を付けると「触れる見本」、付けなければ従来の作業台（同じ端末で切り替えて比べる）
const BENCH_NEW = new URLSearchParams(window.location.search).get("bench") === "new";
import { ConversationView, type Topic } from "./ConversationView";
import { SAMPLE_RESIDENT } from "../game/sample-resident";
import { Frame } from "./Frame";
import { SoundButton } from "./SoundButton";
import { GameView } from "./GameView";
import { TownMap } from "./TownMap";
import { nextStop, stopHint } from "../game/landmarks";
import { TownMenu } from "./TownMenu";
import { Prologue } from "./Prologue";
import { FIRST_HINT, RESUME_NOTE_MS, resumeLine, type Intro } from "../game/prologue";
import { PHONE_QUERY } from "../game/view-size";
import { InterventionPanel } from "./InterventionPanel";
import { slotAdvanceBlocked } from "../game/intervention";
import { RefreshGate, refreshedState, refreshNote } from "../game/state-refresh";
import { fetchPlaythrough } from "../api/playthrough";
import { fetchResult } from "../api/result";
import { actionLabel } from "../game/action-label";
import { FESTIVAL_GUIDE, festivalNote } from "../game/festival-note";
import { afterClose, aheadNote, budgetStop, describeEvent, festivalGoal, nextStepLabel, outcomeNote, slotLabel, SlotAdvancer, statusLabel, type BudgetStop } from "../game/time-slot";

// 時間帯を進めた結果の表示。error：通信・HTTP の失敗（同じ時間帯をもう一度送れる）。note：409 の案内。last：直前に確定した時間帯の出来事
type SlotView = { sending: boolean; error: string | null; note: string | null; last: TimeSlot | null };
const SLOT_IDLE: SlotView = { sending: false, error: null, note: null, last: null };

type Load = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; town: Town };
// 住民との会話は、話している住民の id（resident-a など）で持つ。
// bench：作業台（修理パズル）、bench-note：作業台を使えないときの短い案内（依頼を受ける前・直した後）
type Overlay = null | "prologue" | "menu" | "map" | "shop" | "bench" | "bench-note" | "budget" | PartSpotId | ResidentSpotId | NpcSpotId;
const opens = (id: SpotId, r: Repair): Overlay => (id === "bench" ? (canUseBench(r) ? "bench" : "bench-note") : id);
const FAR_NOTE_MS = 2500; // 遠くをタップしたときの案内を出しておく時間
const FRAME_LABEL: Record<"prologue" | "menu" | "map" | "shop" | "bench" | "bench-note" | "budget", string> = { prologue: "プロローグ", menu: "街・徒歩", map: "地図", shop: "スクーター修理・依頼", bench: "作業台・修理", "bench-note": "作業台", budget: "中断" };
const frameLabel = (o: Exclude<Overlay, null>) =>
  (isResidentSpot(o as SpotId) ? "住民との会話" : isNpcSpot(o as SpotId) ? "会話" : partOfSpot(o as SpotId) ? "部品の発見" : FRAME_LABEL[o as keyof typeof FRAME_LABEL]);

// スクーター修理の返答を作り直す目印（状態が変わったら会話を最初から出す）
const replyKey = (r: Repair) => (!r.accepted ? "offered" : r.done ? "done" : `collecting-${r.collected.length}`);
const noop = () => () => {};

// スマホ表示か（街の映し方・CSS と同じ条件）。画面の回転などで切り替わったら描き直す
function usePhone(): boolean {
  return useSyncExternalStore(
    (fn) => { const m = window.matchMedia(PHONE_QUERY); m.addEventListener("change", fn); return () => m.removeEventListener("change", fn); },
    () => window.matchMedia(PHONE_QUERY).matches
  );
}

// スマホの「行きたい場所をタップすると歩きます」は初回だけ出す。一度歩いたらこのブラウザでは次から出さない
// （遊びの進行ではなく画面の案内の記録。保存できない環境では毎回出るだけで、止まらない）
const WALK_HINT_KEY = "butterfly-town.walk-hint-seen";
function walkHintSeen(): boolean { try { return localStorage.getItem(WALK_HINT_KEY) === "1"; } catch { return false; } }
function saveWalkHintSeen() { try { localStorage.setItem(WALK_HINT_KEY, "1"); } catch { /* 保存できなくても続ける */ } }

// intro：街へ入るときの見せ方（new＝プロローグ、resume＝現在の日時を短く）。見せ終わったら onIntroDone
type Props = { intro?: Intro; onIntroDone?: () => void; playthrough: PlaythroughState | null; onPlaythroughChange: (s: PlaythroughState) => void; onExitToTitle: () => void; onShowResult: () => void };

export function TownScreen({ intro = null, onIntroDone, playthrough, onPlaythroughChange, onExitToTitle, onShowResult }: Props) {
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [overlay, setOverlay] = useState<Overlay>(intro === "new" ? "prologue" : null);
  const [firstHint, setFirstHint] = useState(intro === "new"); // 新しい街の最初の案内（Ren に話しかける）だけを出している間
  const [resumeNote, setResumeNote] = useState(intro === "resume");
  const main = useRef<HTMLElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const mapButton = useRef<HTMLButtonElement>(null);
  const talkButton = useRef<HTMLButtonElement>(null);
  const advancer = useMemo(() => new SlotAdvancer(), []);
  const talkIds = useMemo(() => new InterventionRequestId(), []); // 住民との会話の送信番号（#32）
  const [slot, setSlot] = useState<SlotView>(SLOT_IDLE);
  const [stop, setStop] = useState<BudgetStop | null>(null); // 予算不足で止めたときの中断の案内（S22 の最小版）
  const [budgetPending, setBudgetPending] = useState(false); // 予算不足の案内をまだ見てもらっていない（別の画面を開いていた）
  const slotButton = useRef<HTMLButtonElement>(null);
  const [intervening, setIntervening] = useState(false); // 特殊介入（#33）を送っている間は、時間帯を進めない

  // 別のタブ・ウィンドウから戻ったら、Rails の状態を読み直して合わせる。送信と重なったときの順番は RefreshGate が決める
  const shown = useRef({ playthrough, onPlaythroughChange });
  shown.current = { playthrough, onPlaythroughChange };
  const gate = useMemo(() => new RefreshGate(
    async () => { const current = await fetchPlaythrough(); return { current, result: current ? null : await fetchResult() }; },
    ({ current, result }) => {
      const before = shown.current.playthrough;
      const after = before && refreshedState(before, current, result);
      if (!before || !after) return;
      shown.current.onPlaythroughChange(after);
      const note = refreshNote(before, after);
      // 時間帯が変わっていたら、前の時間帯の「もう一度送る」は消す（押すと次の時間帯を進めてしまうため）
      if (note) setSlot((v) => (after.status === "finished" || after.timeIndex !== before.timeIndex ? { ...SLOT_IDLE, note } : { ...v, note }));
    }
  ), []);
  useEffect(() => {
    const back = () => { if (document.visibilityState === "visible" && shown.current.playthrough?.status === "in_progress") gate.request(); };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    window.addEventListener("pageshow", back);
    return () => { gate.stop(); document.removeEventListener("visibilitychange", back); window.removeEventListener("focus", back); window.removeEventListener("pageshow", back); };
  }, [gate]);
  // 返事が届かなかった会話。読み直して「もう話した」になっても、同じ話題だけは同じ送信番号で送り直せるようにする（返事を受け取るため）
  const [lostTalk, setLostTalk] = useState<string | null>(null);

  useEffect(() => {
    const ac = new AbortController();
    setLoad({ status: "loading" });
    fetchTown(ac.signal)
      .then((town) => setLoad({ status: "ready", town }))
      .catch((e: Error) => { if (!ac.signal.aborted) setLoad({ status: "error", message: e.message }); });
    return () => ac.abort();
  }, [attempt]);

  const town = load.status === "ready" ? load.town : null;
  const session = useMemo(() => (town ? new Session(town, [], TALKING_NPCS) : null), [town]); // 固定NPC（#107）は本編の街だけに置く
  const near = useSyncExternalStore(session?.subscribe ?? noop, () => session?.nearSpot ?? null);
  const selected = useSyncExternalStore(session?.subscribe ?? noop, () => session?.selectedSpot ?? null);
  const repair = useSyncExternalStore(session?.subscribe ?? noop, () => session?.repair ?? START);
  const walked = useSyncExternalStore(session?.subscribe ?? noop, () => session?.hasWalked ?? false);
  const phone = usePhone();
  const [infoOpen, setInfoOpen] = useState(false);
  const [hintSeen] = useState(walkHintSeen);
  useEffect(() => { if (walked) saveWalkHintSeen(); }, [walked]);
  // 次の行き先の方向の案内に使う、人物の位置（歩いている間も 0.5 秒ごとに読み直す。50 ごとに丸めて、同じなら描き直さない）
  const [here, setHere] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    if (!session) return;
    const read = () => { const p = session.sim.pos, q = { x: Math.round(p.x / 50) * 50, y: Math.round(p.y / 50) * 50 }; setHere((o) => (o && o.x === q.x && o.y === q.y ? o : q)); };
    read();
    const id = window.setInterval(read, 500);
    return () => window.clearInterval(id);
  }, [session]);

  // スマホ：街の絵に重ねた情報欄の下端を Session に伝え、名札をその下に収める（#70）。札の段数が変われば測り直す
  const topBar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = topBar.current;
    if (!session) return;
    if (!el) { session.hudBottom = 0; return; }
    const measure = () => {
      session.hudBottom = phone ? el.getBoundingClientRect().bottom : 0;
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    window.addEventListener("resize", measure);
    return () => { ro.disconnect(); window.removeEventListener("resize", measure); };
  }, [session, phone, playthrough !== null]);

  useEffect(() => {
    if (!session) return;
    if (overlay) session.pause(); else session.resume();
  }, [overlay, session]);

  // 住民（#31）：Rails が確定した場所（playthrough.residents）に置く。時間帯を進めて状態が変わったら置き直す。
  // 家にいる住民と、地図に無い場所の住民は街の絵に描かず、情報欄に出す
  const placed = useMemo(() => (town && playthrough ? placeResidents(town, playthrough.residents) : null), [town, playthrough]);
  useEffect(() => { if (session) session.setResidents(placed?.onMap ?? []); }, [session, placed]);

  // スマホ：近くの住民・スクーター修理・部品をタップすると、その会話・発見の画面をすぐ開く（確定の操作は開いた画面の中）
  useEffect(() => {
    if (!session) return;
    session.onOpen = (id) => setOverlay((o) => o ?? opens(id, session.repair));
    return () => { session.onOpen = null; };
  }, [session]);

  // 遠くをタップしたときの「近づくと話せます」は短く出して消す
  useEffect(() => {
    if (!session || !selected) return;
    const t = setTimeout(() => session.clearSelection(), FAR_NOTE_MS);
    return () => clearTimeout(t);
  }, [session, selected]);

  // PC：「M」キーで地図（全体図）を開く（何も重ねていないときだけ）。地図を閉じるのも M キー（TownMap の中で受ける）
  useEffect(() => {
    if (!session || overlay) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "m" && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat) { e.preventDefault(); setOverlay("map"); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [session, overlay]);

  // 近くの場所の名前と、できること（部品は「調べる」、住民とスクーター修理は「話す」）
  const nameOf = (id: SpotId) => { const p = partOfSpot(id); return p ? PARTS[p].name : id === "shop" ? SHOP.name : id === "bench" ? BENCH.name : isResidentSpot(id) ? session?.residentOf(id)?.name ?? "" : isNpcSpot(id) ? talkingNpc(id)?.name ?? "" : ""; };
  // 部品は「調べる」、作業台は「使う」、住民とスクーター修理は「話す」
  const kind = (id: SpotId | null) => (!id ? "talk" : partOfSpot(id) ? "look" : id === "bench" ? "use" : "talk");
  const CAN = { look: "を調べられます", use: "を使えます", talk: "と話せます" } as const;
  const ABLE = { look: "調べられます", use: "使えます", talk: "話せます" } as const;
  // ボタンの文。スクーター修理は店の名前ではなく、話す相手（整備士のルカ）の名前にする
  const action = (id: SpotId | null) => actionLabel(kind(id), !id ? null : id === "shop" ? LUKA.name : nameOf(id));
  const canDo = (id: SpotId) => `${id === "shop" ? `${SHOP.name}の${LUKA.name}` : nameOf(id)}${CAN[kind(id)]}`;
  const approach = (id: SpotId) => `${nameOf(id)}に近づくと${ABLE[kind(id)]}`;
  const tapToDo = (id: SpotId) => `${nameOf(id)}をタップすると${ABLE[kind(id)]}`;
  const open = () => near && setOverlay((o) => o ?? opens(near, repair));
  // 住民との会話の話題（#32）。返事は Rails に送って受け取る。通信に失敗して送り直すときは同じ送信番号を使う（二重に数えない）。
  // 「部品のこと」（#64）も Rails に送って同じ会話枠に数え、受け付けられたら画面の固定のヒントを出す
  const residentTopics = (key: string): Topic[] => {
    if (!playthrough) {
      const parts: Topic[] = canAskAboutParts(repair) ? [{ label: "部品のこと", lines: partHint(repair, key).lines }] : [];
      return [{ label: "世間話", lines: SAMPLE_RESIDENT.lines }, ...parts];
    }
    return talkTopics(playthrough, canAskAboutParts(repair)).map((t): Topic => ({
      label: t.label, disabled: lostTalk === `${key}:${t.key}:${playthrough.timeIndex}` ? null : t.disabled,
      load: async () => {
        const content = `${key}:${t.key}:${playthrough.timeIndex}`;
        const id = talkIds.for(content);
        gate.begin();
        try {
          const r = await sendConversation({ resident: key, topic: t.key, requestId: id });
          talkIds.reset();
          setLostTalk(null);
          if (r.state) onPlaythroughChange(r.state);
          return answerLines(r, t.key === "parts" ? partHint(repair, key).lines : undefined);
        } catch (e) {
          setLostTalk(content);
          return [{ speaker: "note", text: `${(e as Error).message}。もう一度話しかけると、同じ会話を送り直します（二重には数えません）。` }];
        } finally {
          gate.end();
        }
      }
    }));
  };

  // 介入が確定したら、介入の相手へ蝶を放つ（#65）。動きを減らす設定では、その場で羽を動かすだけ
  const releaseButterfly = (event: TimeSlotEvent) => {
    if (!session || load.status !== "ready") return;
    session.releaseButterfly(butterflyTarget(event, load.town, session.residents), window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  };
  const badge = errandBadge(repair);
  const goal = nextStop(repair); // 地図の「次はここ」
  const goalHint = here ? stopHint(here, repair) : null; // 「次はスクーター修理：すぐそばの左上です。…」
  const reply = shopReply(repair);
  const partOpen = overlay ? partOfSpot(overlay as SpotId) : null;
  const npcTalk = overlay && isNpcSpot(overlay as SpotId) ? talkingNpc(overlay as NpcSpotId) : null;
  // 会話の相手は、話している間に街から離れても（別の画面で時間帯が進んだなど）変えない。画面だけ消えて操作できなくなるのを防ぐ
  const talker = overlay && isResidentSpot(overlay as SpotId) ? playthrough?.residents.find((r) => residentSpotId(r.key) === overlay) : undefined;
  const talking = talker ? { key: talker.key, name: residentName(talker.key) } : null;

  // 誰かと話す・何かを調べる・時間帯を進めると、最初の案内は終わり、いつもの案内に戻る
  useEffect(() => {
    if ((overlay && overlay !== "prologue" && overlay !== "menu" && overlay !== "map") || (playthrough?.timeIndex ?? 0) > 0) setFirstHint(false);
  }, [overlay, playthrough?.timeIndex]);
  // 続きから：現在の日時を、街の読み込みが終わってから短く出して消す
  useEffect(() => {
    if (!session || !resumeNote) return;
    const t = setTimeout(() => { setResumeNote(false); onIntroDone?.(); }, RESUME_NOTE_MS);
    return () => clearTimeout(t);
  }, [session, resumeNote, onIntroDone]);

  // 会話は何も重ねていないときだけ開く（メニューから会話へ切り替わらない）。閉じたら、開いたボタンへフォーカスを戻す。
  // 予算不足の案内を保留していたら、閉じたあとにそれを出す（フォーカスは案内の「街に戻る」へ）
  const close = (back: RefObject<HTMLElement | null>) => {
    const next = afterClose(overlay, budgetPending);
    if (overlay === "budget") setBudgetPending(false);
    setOverlay(next);
    if (!next) requestAnimationFrame(() => back.current?.focus());
  };

  // 時間帯を進める：いまの時間帯を Rails で確定し、次の時間帯の状態とその時間帯の出来事を出す。
  // 送っている間はボタンを押せない。さらに SlotAdvancer が、再描画より先に届いた2回目の押下でも要求を1回にまとめる。
  // 通信に失敗したら、同じ時間帯をもう一度送れる（届いていた場合も Rails が確定済みとして同じ出来事を返し、二重には進まない）
  const finished = playthrough?.status === "finished";
  const advance = async () => {
    if (!playthrough || slotAdvanceBlocked({ finished, slotSending: slot.sending, intervening })) return;
    setSlot((v) => ({ ...v, sending: true, error: null, note: null }));
    setBudgetPending(false);
    gate.begin();
    try {
      const r = await advancer.advance(playthrough.timeIndex);
      if (r.ok) {
        onPlaythroughChange(r.state);
        setSlot({ ...SLOT_IDLE, note: aheadNote(playthrough.timeIndex, r), last: r.timeSlot });
      } else {
        const n = outcomeNote(r.error);
        if (n.adopt) onPlaythroughChange(r.state);
        setSlot((v) => ({ ...v, sending: false, note: n.text }));
        // 予算不足：時間帯は確定していない。中断の案内を街の上に重ねて出す。
        // 待つ間にメニュー・会話などを開いていたら、それは閉じずに案内を保留し、閉じたあとに出す
        if (r.error === "budget") { setStop(budgetStop(r.state, r.resumeAt)); setBudgetPending(true); setOverlay((o) => o ?? "budget"); }
      }
    } catch (e) {
      setSlot((v) => ({ ...v, sending: false, error: (e as Error).message }));
    } finally {
      gate.end();
    }
  };

  // 帯の右端：地図（全体図）とメニュー。地図は会話などを開いている間は押せない
  const menuToggle = session && (<>
    <button type="button" ref={mapButton} className="btn menu-button map-button" aria-haspopup="dialog" aria-expanded={overlay === "map"}
      aria-controls="town-map" aria-keyshortcuts="M" disabled={overlay !== null && overlay !== "map"}
      onClick={() => (overlay === "map" ? close(mapButton) : setOverlay("map"))}>
      地図
    </button>
    <button type="button" ref={menuButton} className="btn menu-button" aria-haspopup="dialog" aria-expanded={overlay === "menu"}
      aria-controls="town-menu" disabled={overlay !== null && overlay !== "menu"}
      onClick={() => (overlay === "menu" ? close(menuButton) : setOverlay("menu"))}>
      メニュー
    </button>
  </>);

  // 時間帯の操作（時間帯を進める・介入・結果）。PC は街の情報の下に、スマホは街の絵の上の帯に置く
  const slotBar = session && playthrough ? (
    <div className="slot-bar">
      <SoundButton className="btn small" />
      {finished ? (
        // 15の時間帯が終わったら（#34）：時間帯を進める・介入はもうできないので、その場所に「結果を見る」を出す
        <button type="button" className="btn primary slot-button result-button" aria-describedby="slot-result" onClick={onShowResult}>
          結果を見る →<small>15の時間帯が終わりました</small>
        </button>
      ) : (
        <>
          <button type="button" ref={slotButton} className="btn slot-button" disabled={slotAdvanceBlocked({ finished, slotSending: slot.sending, intervening })} aria-describedby="slot-result" onClick={advance}>
            {slot.sending ? "進めています…" : slot.error ? "もう一度送る" : "時間帯を進める"}
            <small>{nextStepLabel(playthrough)}</small>
          </button>
          <InterventionPanel playthrough={playthrough} slotSending={slot.sending} onPlaythroughChange={onPlaythroughChange}
            onDone={(text, event) => { setSlot((v) => ({ ...v, error: null, note: text })); releaseButterfly(event); }} onSendingChange={(sending) => { setIntervening(sending); if (sending) gate.begin(); else gate.end(); }} />
        </>
      )}
      <div id="slot-result" className="slot-result" aria-live="polite">
        {slot.error && <p className="slot-error" role="alert">{slot.error}。「もう一度送る」で同じ時間帯を送り直します（二重には進みません）。</p>}
        {slot.note && <p className="slot-note">{slot.note}</p>}
        {/* 祭りの準備：増えたら「誰の行動で +いくつ」を先頭に（準備をした出来事はここにまとめる）。まだ1度も進めていない間は、増える条件を書く（スマホは帯が狭いので「遊び方」だけ） */}
        {!phone && !slot.last && !slot.note && !slot.error && !finished && <p className="slot-note">{FESTIVAL_GUIDE}</p>}
        {slot.last && (
          <p className="slot-events">
            <span className="slot-title">{slotLabel(slot.last.timeIndex)}：</span>
            {!phone && festivalNote(slot.last.events).gained > 0 && <span className="festival-gain">{festivalNote(slot.last.events).text}</span>}
            {slot.last.events.length ? slot.last.events.filter((e) => phone || e.kind !== "worked").map(describeEvent).join("／") : "出来事はありませんでした"}
            {!phone && festivalNote(slot.last.events).gained === 0 && <span className="slot-note">（{festivalNote(slot.last.events).text}）</span>}
          </p>
        )}
      </div>
    </div>
  ) : null;

  return (
    <Frame label={overlay ? frameLabel(overlay) : "街・徒歩"} actions={menuToggle} className="town-frame">
      <main className="town-main" ref={main} tabIndex={-1}>
        {load.status === "loading" && <p className="status">街の地図を読み込んでいます…</p>}
        {load.status === "error" && (
          <div className="status error" role="alert">
            <p>{load.message}</p>
            <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>もう一度読み込む</button>
            <button type="button" className="btn" onClick={onExitToTitle}>トップへ戻る</button>
          </div>
        )}
        {session && (
          <>
            {/* 街の絵・情報・操作をひとまとまりにして画面の中央に置く（絵の縦横比は 1375×825＝5:3 のまま） */}
            <div className="town-stage" inert={overlay !== null}>
              <div className="town-top" ref={topBar}>
              {/* PC：いちばん長い中身の見本（town-info-probe）を見えないまま同じマス目に重ね、その高さを最初から取っておく。
                  依頼の進み具合・時間帯で札が長くなっても情報欄が折り返さず、街の絵の大きさ・位置が変わらない */}
              <div className="town-info-slot">
              {!phone && (
                <div className="town-info town-info-probe" aria-hidden="true">
                  <button type="button" className="badge errand-badge" tabIndex={-1}>{LONGEST_ERRAND}<span className="errand-map">地図で見る</span></button>
                  <span className="town-name">{session.town.name}</span>
                  {playthrough && <span className="badge town-status">{longestStatus(playthrough.timeSlots, playthrough.successProgress)}</span>}
                  {playthrough?.residents.map((r) => <span key={r.key} className="badge resident-away">{awayLine({ key: r.key, name: residentName(r.key), where: longestWhere(session.town) })}</span>)}
                  <span className="badge">ゲスト・位置と修理は保存なし</span>
                </div>
              )}
              <div className="town-info" aria-label="街の情報">
                {firstHint ? null : goal ? (
                  // 依頼の札は、押すと地図を開いて次の行き先（次はここ）を見せる
                  <button type="button" className="badge errand-badge" aria-live="polite" aria-haspopup="dialog" aria-controls="town-map"
                    title="地図で場所を見る" disabled={overlay !== null} onClick={() => setOverlay("map")}>{badge}<span className="errand-map">地図で見る</span></button>
                ) : <span className="badge errand-badge" aria-live="polite">{badge}</span>}
                {phone && (
                  <button type="button" className="town-info-toggle" aria-expanded={infoOpen}
                    onClick={() => setInfoOpen((open) => !open)}>
                    街の情報 <span aria-hidden="true">{infoOpen ? "▴" : "▾"}</span>
                  </button>
                )}
                {/* スマホ：祭りの準備の目標は「街の情報」を開かなくても見せる */}
                {phone && playthrough && <span className="badge festival-goal">{festivalGoal(playthrough)}</span>}
                {/* スマホは操作の帯が狭く、出来事の欄では切れるので、準備が進んだ知らせは街の絵の上の札に出す（次に時間帯を進めるまで） */}
                {phone && slot.last && festivalNote(slot.last.events).gained > 0 && <span className="festival-gain" role="status">{festivalNote(slot.last.events).short}</span>}
                {(!phone || infoOpen) && (
                  <>
                    <span className="town-name">{session.town.name}</span>
                    {playthrough && <span className="badge town-status">{statusLabel(playthrough)}</span>}
                    {placed?.away.map((r) => <span key={r.key} className="badge resident-away">{awayLine(r)}</span>)}
                    <span className="badge">ゲスト・位置と修理は保存なし</span>
                  </>
                )}
              </div>
              </div>
              {!phone && slotBar}
              </div>
              {/* スマホ：時間帯の操作は街の絵に重ねず、街の絵の上の帯に置く（重ねると、その下の道をタップしても歩けなかった） */}
              {phone && slotBar && <div className="town-controls">{slotBar}</div>}
              <div className="world-wrap">
                <GameView session={session} />
              </div>
              {phone ? (
                // スマホ：住民・スクーター修理・部品は、近くでタップするとすぐ開く（距離は PC と同じ）。遠くでタップすると短く案内する。
                // 近くにいる間は「タップすると話せます」と添える。移動の説明は初回だけ
                <div className="town-actions">
                  <p className="hint" id="talk-hint" aria-live="polite">
                    {selected && near !== selected ? `${approach(selected)}。` : near ? `${tapToDo(near)}。` : firstHint ? FIRST_HINT : !walked && !hintSeen ? `行きたい場所をタップすると歩きます。長押しで歩き続けます。${goalHint ?? ""}` : goalHint ?? ""}
                  </p>
                </div>
              ) : (
                <div className="town-actions">
                  <button type="button" ref={talkButton} className="btn primary" disabled={!near} aria-describedby="talk-hint" onClick={open}>
                    {action(near)} →
                  </button>
                  <p className="hint" id="talk-hint">
                    {selected && near !== selected ? `${approach(selected)}。` : near ? `${canDo(near)}。` : firstHint ? FIRST_HINT : goalHint ?? "住民やスクーター修理に近づくと話せます。"}
                    {!firstHint && "行きたい場所をクリックすると歩きます（長押しで歩き続けます）。"}
                  </p>
                </div>
              )}
            </div>
            {resumeNote && playthrough && <p className="resume-note" role="status">{resumeLine(playthrough)}</p>}
            {overlay === "prologue" && <Prologue onDone={() => { onIntroDone?.(); close(main); }} />}
            {overlay === "map" && <TownMap town={session.town} here={session.sim.pos} residents={placed} goal={goal?.name ?? null} onClose={() => close(mapButton)} />}
            {overlay === "menu" && <TownMenu onClose={() => close(menuButton)} onExitToTitle={onExitToTitle} aiDecisions={session.town.aiDecisions ?? false} aiConversation={session.town.aiConversation ?? false} />}
            {talking && (
              // 住民との会話（#32）：決まった話題から選び、返事は決まった文。住民の行動判断が実LLM（#30）のときは、そのことを分けて書く
              // 1時間帯に会話1回。依頼を受けてから修理が終わるまでは「部品のこと」（#64・固定のヒント）も選べ、同じ1回に数える
              <ConversationView title={talkLabels(talking.name, session.town.aiDecisions ?? false, session.town.aiConversation ?? false).title} speaker={talking.name} badge={talkLabels(talking.name, session.town.aiDecisions ?? false, session.town.aiConversation ?? false).badge}
                lines={SAMPLE_RESIDENT.lines} topics={residentTopics(talking.key)}
                about={talkLabels(talking.name, session.town.aiDecisions ?? false, session.town.aiConversation ?? false).about}
                onClose={() => close(talkButton)} />
            )}
            {overlay === "shop" && (
              // 返答は依頼の状態ごとに変わる。受けると、同じウィンドウで次の状態の返答を最初から出す（key で作り直す）。
              // 作業台は店の左の作業場にあるので、店先からは開かない（受けるだけ）
              <ConversationView key={replyKey(repair)} title={`${SHOP.name}・${LUKA.name}との会話`} speaker={LUKA.name} badge="固定の返答・AI未接続"
                lines={reply.lines}
                action={reply.action && { label: reply.action.label, run: () => { session.act(accept); } }}
                onClose={() => close(talkButton)} />
            )}
            {npcTalk && (
              // 固定NPC（#107）：決まったセリフだけ。AI 住民ではないので、会話の回数を使わず、Rails にも送らない
              <ConversationView title={`${npcTalk.role}・${npcTalk.name}との会話`} speaker={npcTalk.name} badge="決まったセリフ・AI未接続"
                lines={npcTalk.lines} about="決まったセリフです（AIの返答ではありません）。住民の会話の回数は使いません。"
                onClose={() => close(talkButton)} />
            )}
            {partOpen && (
              // 受け取ると部品は街から消えるので、ウィンドウも閉じる
              <ConversationView title="部品の発見" speaker={PARTS[partOpen].name} badge="試作・保存なし" lines={partFind(partOpen)}
                action={{ label: "部品を受け取る", run: () => { session.act((r) => collect(r, partOpen)); close(talkButton); } }}
                onClose={() => close(talkButton)} />
            )}
            {overlay === "budget" && stop && (
              // 中断画面（S22）の最小版：AI を使えない理由・確定していない時間帯・確定済みの進み具合・保存・再開の時期
              <section className="suspend-panel" role="dialog" aria-modal="true" aria-labelledby="suspend-title">
                <h2 id="suspend-title">AI の処理を中断しました</h2>
                <p>{stop.reason}</p>
                <p>{stop.slot}</p>
                <dl>
                  <dt>進み具合</dt><dd>{stop.progress}</dd>
                  <dt>保存</dt><dd>{stop.saved}</dd>
                  <dt>再開</dt><dd>{stop.resume}</dd>
                </dl>
                <div className="suspend-actions">
                  <button type="button" className="btn primary" autoFocus onClick={() => close(slotButton)}>街に戻る</button>
                  <button type="button" className="btn" onClick={onExitToTitle}>トップへ戻る</button>
                </div>
              </section>
            )}
            {overlay === "bench-note" && (
              <ConversationView title={BENCH.name} speaker={BENCH.name} badge="試作・保存なし" lines={benchNote(repair)} onClose={() => close(talkButton)} />
            )}
            {overlay === "bench" && (BENCH_NEW
              ? <RepairBenchTouch session={session} onClose={() => close(talkButton)} />
              : <RepairBench session={session} onClose={() => close(talkButton)} />)}
          </>
        )}
      </main>
    </Frame>
  );
}
