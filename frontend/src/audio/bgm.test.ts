// BGM：最初は音なし。「音：オン」を押したときだけ曲を読み込んで流し、タブを離れている間は止める
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { TitleScreen } from "../ui/TitleScreen";
import { TownMenu } from "../ui/TownMenu";
import { Bgm, BGM_CREDIT, BGM_SRC } from "./bgm";

type Fs = { statSync(path: URL): { size: number } };
const fs = (globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }).process.getBuiltinModule("node:fs") as Fs;
const nop = () => {};
// トップの水の初期値は window.matchMedia を見る。テストは node で動くので、動きを減らす設定ありとして置く
(globalThis as unknown as { window?: unknown }).window ??= { matchMedia: () => ({ matches: true }) };

function setup(play: () => Promise<void> = () => Promise.resolve()) {
  const audio = { loop: false, play: vi.fn(play), pause: vi.fn() };
  const create = vi.fn((_src: string) => audio);
  return { audio, create, bgm: new Bgm(create) };
}

describe("BGM", () => {
  it("最初はオフで、押すまで曲を読み込まない", () => {
    const { bgm, create } = setup();
    expect(bgm.on).toBe(false);
    expect(create).not.toHaveBeenCalled();
  });

  it("オンにすると繰り返しで流れ、オフにすると止まる。曲の読み込みは1回だけ", async () => {
    const { bgm, create, audio } = setup();
    await bgm.toggle();
    expect(create).toHaveBeenCalledWith(BGM_SRC);
    expect(audio.loop).toBe(true);
    expect(audio.play).toHaveBeenCalledTimes(1);
    expect(bgm.on).toBe(true);
    await bgm.toggle();
    expect(audio.pause).toHaveBeenCalled();
    expect(bgm.on).toBe(false);
    await bgm.toggle();
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("タブを離れると止まり、戻ると続きが流れる。オフのときは、戻っても流れない", async () => {
    const { bgm, audio } = setup();
    bgm.setHidden(true); bgm.setHidden(false);
    expect(audio.play).not.toHaveBeenCalled();
    await bgm.toggle();
    bgm.setHidden(true);
    expect(audio.pause).toHaveBeenCalledTimes(1);
    expect(bgm.on).toBe(true);
    bgm.setHidden(false);
    expect(audio.play).toHaveBeenCalledTimes(2);
  });

  it("流せなかったときはオフの表示に戻し、失敗を知らせる。もう一度押せる", async () => {
    const { bgm } = setup(() => Promise.reject(new Error("NotSupportedError")));
    await bgm.toggle();
    expect(bgm.on).toBe(false);
    expect(bgm.failed).toBe(true);
  });

  it("流し始める途中で止めたとき（play の中断）は、失敗として扱わない", async () => {
    let reject: (e: Error) => void = nop;
    const { bgm } = setup(() => new Promise((_, r) => { reject = r; }));
    const starting = bgm.toggle();
    await bgm.toggle();
    reject(new Error("AbortError"));
    await starting;
    expect(bgm.on).toBe(false);
    expect(bgm.failed).toBe(false);
  });

  it("状態が変わったら画面へ知らせる", async () => {
    const { bgm } = setup();
    const changed = vi.fn();
    const off = bgm.subscribe(changed);
    await bgm.toggle();
    expect(changed).toHaveBeenCalled();
    off(); changed.mockClear();
    await bgm.toggle();
    expect(changed).not.toHaveBeenCalled();
  });

  it("曲はリポジトリにあり、2.5MB までに収める（通信量のため）", () => {
    const { size } = fs.statSync(new URL(`../../public${BGM_SRC}`, import.meta.url));
    expect(size).toBeGreaterThan(100_000);
    expect(size).toBeLessThan(2_500_000);
  });
});

describe("音のボタン", () => {
  it("トップと街のメニューに「音：オフ」で出る", () => {
    const title = renderToStaticMarkup(createElement(TitleScreen, { onGuest: nop, onHowTo: nop, onLastResult: nop }));
    const menu = renderToStaticMarkup(createElement(TownMenu, { onClose: nop, onExitToTitle: nop }));
    for (const html of [title, menu]) expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*>音：オフ<\/button>/);
  });

  it("メニューに、曲名と AI で作った曲であることを書く", () => {
    const menu = renderToStaticMarkup(createElement(TownMenu, { onClose: nop, onExitToTitle: nop }));
    expect(menu).toContain(BGM_CREDIT);
    expect(BGM_CREDIT).toMatch(/紫月夜のオルゴール.*Mureka.*AI/);
  });
});
