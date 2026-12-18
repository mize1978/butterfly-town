// 曲をつなぎ目なしで繰り返す。<audio loop> は mp3 の前後の無音で一瞬途切れるので、Web Audio で曲の1周ぶん（start〜end 秒）だけを繰り返す
export type Loop = { start: number; end: number };

export class LoopPlayer {
  private ctx: AudioContext | null = null;
  private ready: Promise<void> | null = null;

  constructor(private src: string, private loop: Loop, private createContext = () => new AudioContext()) {}

  // 音を出す準備（resume）は、押したその場で呼ぶ。読み込みは最初の1回だけ
  async play(): Promise<void> {
    const ctx = (this.ctx ??= this.createContext());
    const resumed = ctx.resume();
    await (this.ready ??= this.load(ctx));
    await resumed;
  }

  pause() { void this.ctx?.suspend(); }

  private async load(ctx: AudioContext) {
    const res = await fetch(this.src);
    if (!res.ok) throw new Error(`曲を読み込めませんでした（HTTP ${res.status}）`);
    const source = ctx.createBufferSource();
    source.buffer = await ctx.decodeAudioData(await res.arrayBuffer());
    source.loop = true;
    source.loopStart = this.loop.start;
    source.loopEnd = this.loop.end;
    source.connect(ctx.destination);
    source.start(0, this.loop.start);
  }
}
