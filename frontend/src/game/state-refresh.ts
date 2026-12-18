// 街の画面に戻ったとき（別のタブ・ウィンドウから）に、Rails の状態を読み直す決まり。
// 同じブラウザの別のタブで進めた・介入した・話した分が、古い表示のまま残らないようにする（2026-12-19 みぜ）
import type { PlaythroughState } from "../api/playthrough";
import type { FestivalResult } from "../api/result";

// 読み直しと、送信（時間帯・介入・会話）の順番の管理。送信の応答はいつも読み直しより新しいものとして扱う：
// 送っている間は読み直さない。読み直しの途中で送信が始まったら、その読み直しの結果は捨てる（古い状態で上書きしない）。
// どちらも、送信が全部終わってから1回だけ読み直す
export class RefreshGate<T> {
  private sending = 0;
  private turn = 0; // 読み直しの番号。送信が始まる・次の読み直しが始まると古い番号は無効になる
  private reading = false;
  private wanted = false;
  private startedAt = -Infinity;

  constructor(private readonly read: () => Promise<T>, private readonly apply: (v: T) => void, private readonly now: () => number = () => Date.now()) {}

  // 戻ったとき。visibilitychange と focus は続けて届くので、1秒以内の2回目は数えない
  request(): void {
    if (this.sending > 0) { this.wanted = true; return; }
    if (this.now() - this.startedAt < 1000) return;
    this.run();
  }

  begin(): void {
    this.sending++;
    if (this.reading) { this.reading = false; this.wanted = true; }
    this.turn++;
  }

  end(): void {
    this.sending = Math.max(0, this.sending - 1);
    if (this.sending === 0 && this.wanted) this.run();
  }

  // 画面を離れた後に届いた結果は使わない
  stop(): void { this.turn++; this.reading = false; this.wanted = false; }

  private run(): void {
    const mine = ++this.turn;
    this.wanted = false;
    this.reading = true;
    this.startedAt = this.now();
    // 読めなかったときは、いまの表示のまま（送るときに Rails が確かめるので、二重には進まない）
    this.read().then((v) => { if (mine === this.turn) { this.reading = false; this.apply(v); } }, () => { if (mine === this.turn) this.reading = false; });
  }
}

// 読み直した状態。進行中の街がもう無いときは、最後に終えた街の結果から「終わった街」にする（別のタブで最後まで進めていた）。
// どちらも無い（Cookie が消えた・期限切れ）ときは null で、表示は変えない
export function refreshedState(shown: PlaythroughState, current: PlaythroughState | null, result: FestivalResult | null): PlaythroughState | null {
  if (current) return current;
  if (!result) return null;
  return { ...shown, status: "finished", timeIndex: shown.timeSlots - 1, festivalProgress: result.festivalProgress, result: result.result, talkAvailable: false };
}

// 読み直して表示が変わったときの案内。変わっていなければ null。
// 別のタブの操作とは限らない（自分の送信の応答だけが届かなかったときもある）ので、理由は書かない
export function refreshNote(before: PlaythroughState, after: PlaythroughState): string | null {
  if (after.status === "finished") return "この街の時間帯は、もう終わっていました。";
  if (after.timeIndex < before.timeIndex) return "新しい街が始まっていたので、いまの街に合わせました。";
  const same = after.timeIndex === before.timeIndex && after.interventionsLeft === before.interventionsLeft
    && after.talkAvailable === before.talkAvailable && after.festivalProgress === before.festivalProgress;
  return same ? null : "街の状態が変わっていたので、最新に合わせました。";
}
