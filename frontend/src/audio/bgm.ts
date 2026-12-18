// BGM（1曲を繰り返す）。最初は音なしで、「音：オン」を押したときに初めて曲を読み込んで流す（いきなり鳴らさない・通信量を使わない）。
// オン・オフは保存しない（開くたびに音なしから始まる）。タブを離れている間は止め、戻ると続きから流す
import { useSyncExternalStore } from "react";

export const BGM_SRC = "/audio/town-bgm.mp3";
export const BGM_CREDIT = "曲：紫月夜のオルゴール（Mureka で作成した AI 音楽）";

type Player = { loop: boolean; play(): Promise<void>; pause(): void };

export class Bgm {
  on = false;
  failed = false; // 直前に押したとき、流せなかった
  private audio: Player | null = null;
  private listeners = new Set<() => void>();

  constructor(private create: (src: string) => Player = (src) => new Audio(src)) {}

  subscribe = (f: () => void) => { this.listeners.add(f); return () => { this.listeners.delete(f); }; };

  // 押したその場で play を呼ぶ（間に待ちを挟むと、ブラウザが「操作なしの再生」とみなして止める）
  toggle(): Promise<void> {
    if (!this.on) return this.play();
    this.set(false, false);
    this.audio?.pause();
    return Promise.resolve();
  }

  setHidden(hidden: boolean) {
    if (!this.on) return;
    if (hidden) this.audio?.pause();
    else void this.play();
  }

  private async play() {
    if (!this.audio) { this.audio = this.create(BGM_SRC); this.audio.loop = true; }
    this.set(true, false);
    try {
      await this.audio.play();
    } catch (e) {
      // 流し始める途中で止めた（オフにした・タブを離れた）ときも play は失敗で返るが、流せなかったわけではない
      if (!this.on || (e as Error).name === "AbortError") return;
      this.audio = null; // 読み込みの失敗なら、次に押したときに読み直す
      this.set(false, true);
    }
  }

  private set(on: boolean, failed: boolean) {
    this.on = on; this.failed = failed;
    this.listeners.forEach((f) => f());
  }
}

const bgm = new Bgm();
if (typeof document !== "undefined") document.addEventListener("visibilitychange", () => bgm.setHidden(document.hidden));

const label = () => (bgm.failed ? "音：流せませんでした（もう一度）" : `音：${bgm.on ? "オン" : "オフ"}`);

// トップと街のメニューに置く。画面を移っても曲は途切れない
export function useBgm() {
  const text = useSyncExternalStore(bgm.subscribe, label, label);
  return { text, on: bgm.on, toggle: () => void bgm.toggle() };
}
