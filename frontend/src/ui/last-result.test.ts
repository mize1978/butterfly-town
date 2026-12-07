// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

// 街の描画だけ置き換える。トップ・結果画面・API は本物を通す。
vi.mock("../title/TitleWater", () => ({
  TitleWater: () => null, initialWaterOn: () => false, saveWaterOn: () => {}
}));
vi.mock("./TownScreen", () => ({ TownScreen: ({ onExitToTitle, playthrough }: { onExitToTitle: () => void; playthrough: { timeIndex: number } | null }) =>
  createElement("button", { onClick: onExitToTitle, "data-time-index": playthrough?.timeIndex }, "街からトップへ") }));
vi.mock("./DressScreen", () => ({ DressScreen: ({ onBack }: { onBack: () => void }) =>
  createElement("button", { onClick: onBack }, "着せ替えからトップへ") }));

const finished = {
  result: "success", festival_progress: 8, success_progress: 7,
  time_slots: 15, interventions_used: 1, events: []
};
const ongoing = {
  status: "in_progress", time_index: 3, time_slots: 15,
  festival_progress: 2, interventions_left: 2, residents: []
};
let host: HTMLDivElement;
let root: Root;
let current: typeof ongoing | null;
let resultReply: () => Promise<Response>;
const fetchMock = vi.fn();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

async function mount() {
  await act(async () => { root.render(createElement(App)); });
}
async function click(label: string) {
  const button = [...host.querySelectorAll("button")].find((b) => b.textContent === label);
  expect(button, `ボタン「${label}」がある`).toBeDefined();
  await act(async () => { button!.click(); });
}
async function remount() {
  await act(async () => root.unmount());
  root = createRoot(host);
  await mount();
}

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  current = null;
  resultReply = async () => json(finished);
  fetchMock.mockReset().mockImplementation(async (url: string, init?: RequestInit) => {
    if (url === "/api/v1/session") return json({ user: null });
    if (url === "/api/v1/playthrough/result") return resultReply();
    if (url === "/api/v1/playthrough" && init?.method === "POST") {
      if (current) return json(current, 200); // Rails と同じく、進行中の街があれば作らずにそれを返す
      current = ongoing;
      return json(ongoing, 201);
    }
    if (url === "/api/v1/playthrough") return current ? json(current) : json({}, 404);
    throw new Error(`想定外のAPI: ${url}`);
  });
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("scrollTo", vi.fn()); // jsdom は scrollTo を持たない（結果画面が開いたときに先頭へ戻す・#79）
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

describe("トップから前回の祭りの結果（#73）", () => {
  it("結果を見る前に再読み込みしても、トップから結果を開ける", async () => {
    await mount();
    await remount();
    await click("前回の祭りの結果");
    expect(host.textContent).toContain("祭りは成功！");
    expect(host.textContent).toContain("祭りの準備 8（成功ライン 7）");
    expect(fetchMock).toHaveBeenCalledWith("/api/v1/playthrough/result", expect.objectContaining({ credentials: "same-origin" }));
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(0);
  });

  it("結果からトップへ戻って、同じ入口からもう一度開ける", async () => {
    await mount();
    await click("前回の祭りの結果");
    await click("トップへ戻る");
    await click("前回の祭りの結果");
    expect(host.textContent).toContain("祭りは成功！");
  });

  it("新しい街を始めた後でも、トップから前回の結果を開ける", async () => {
    await mount();
    await click("ゲストで遊ぶ →");
    await click("着せ替えからトップへ");
    await click("前回の祭りの結果");
    expect(host.textContent).toContain("祭りは成功！");
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
  });

  it("進行中の街へ再開してからトップへ戻った場合も、結果を開ける", async () => {
    current = ongoing;
    await mount();
    await click("街からトップへ");
    await click("前回の祭りの結果");
    expect(host.textContent).toContain("祭りは成功！");
  });

  it("終わった街が無いときは、その案内とトップへの戻り先がある", async () => {
    resultReply = async () => json({}, 404);
    await mount();
    await click("前回の祭りの結果");
    expect(host.textContent).toContain("終わった街がまだありません。");
    await click("トップへ戻る");
    expect(host.textContent).toContain("前回の祭りの結果");
  });

  it("進行中の街があるときは「続きから遊ぶ」になり、押すと新しい街を作らずに進行中の街へ戻る", async () => {
    current = ongoing;
    await mount();
    await click("街からトップへ");
    await click("前回の祭りの結果");
    expect(host.textContent).toContain("祭りは成功！");
    const labels = [...host.querySelectorAll("button")].map((b) => b.textContent);
    expect(labels).not.toContain("もう一度遊ぶ →");
    expect(host.textContent).not.toContain("最初の状態から始まります");
    expect(host.textContent).toContain("進行中の街の続きから遊びます");
    await click("続きから遊ぶ →");
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(0);
    expect(host.textContent).toContain("街からトップへ");
  });

  it("「続きから遊ぶ」は、押したときの進行中の街の状態を Rails から取り直して街へ戻る", async () => {
    current = ongoing;
    await mount();
    await click("街からトップへ");
    current = { ...ongoing, time_index: 5 }; // 別のタブなどで進んだ
    await click("前回の祭りの結果");
    await click("続きから遊ぶ →");
    const town = [...host.querySelectorAll("button")].find((b) => b.textContent === "街からトップへ");
    expect(town?.getAttribute("data-time-index")).toBe("5");
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(0);
  });

  it("「続きから遊ぶ」で取り直しに失敗したら、結果画面に理由を出して押し直せる", async () => {
    current = ongoing;
    await mount();
    await click("街からトップへ");
    await click("前回の祭りの結果");
    fetchMock.mockImplementationOnce(async () => { throw new TypeError("offline"); });
    await click("続きから遊ぶ →");
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("サーバーに接続できませんでした");
    await click("続きから遊ぶ →");
    expect(host.textContent).toContain("街からトップへ");
  });

  it("画面が知らない進行中の街があった（別のタブで始めた）とき、「もう一度遊ぶ」で黙って続きへ進まず、「続きから遊ぶ」に切り替えて知らせる", async () => {
    await mount();
    current = ongoing; // トップを開いた後に、別のタブで街を始めた
    await click("前回の祭りの結果");
    await click("もう一度遊ぶ →");
    expect(host.textContent).not.toContain("着せ替えからトップへ");
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("進行中の街がありました");
    expect(host.textContent).not.toContain("最初の状態から始まります");
    await click("続きから遊ぶ →");
    expect(host.textContent).toContain("街からトップへ");
  });

  it("「続きから遊ぶ」の通信中は「トップへ戻る」を押せない（返事が来て街へ飛ばない）", async () => {
    current = ongoing;
    await mount();
    await click("街からトップへ");
    await click("前回の祭りの結果");
    let release!: () => void;
    fetchMock.mockImplementationOnce(() => new Promise((resolve) => { release = () => resolve(json(ongoing)); }));
    await click("続きから遊ぶ →");
    const back = [...host.querySelectorAll("button")].find((b) => b.textContent === "トップへ戻る");
    expect(back?.disabled).toBe(true);
    await act(async () => { release(); });
    expect(host.textContent).toContain("街からトップへ");
  });

  it("終わった街が無いときは「ゲストで遊ぶ」になり、結果の引き継ぎの注記は出さない", async () => {
    resultReply = async () => json({}, 404);
    await mount();
    await click("前回の祭りの結果");
    const labels = [...host.querySelectorAll("button")].map((b) => b.textContent);
    expect(labels).not.toContain("もう一度遊ぶ →");
    expect(host.textContent).not.toContain("引き継ぎません");
    await click("ゲストで遊ぶ →");
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
    expect(host.textContent).toContain("着せ替えからトップへ");
  });

  it("進行中の街が無く結果があるときは、これまでどおり「もう一度遊ぶ」と最初から始まる注記", async () => {
    await mount();
    await click("前回の祭りの結果");
    expect(host.textContent).toContain("最初の状態から始まります");
    await click("もう一度遊ぶ →");
    expect(fetchMock.mock.calls.filter(([, init]) => init?.method === "POST")).toHaveLength(1);
  });

  it("通信失敗を結果なしと混同せず、その場で再読込できる", async () => {
    resultReply = async () => { throw new TypeError("offline"); };
    await mount();
    await click("前回の祭りの結果");
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("サーバーに接続できませんでした");
    expect(host.textContent).not.toContain("終わった街がまだありません。");
    resultReply = async () => json(finished);
    await click("もう一度読み込む");
    expect(host.textContent).toContain("祭りは成功！");
  });
});

describe("結果画面を開いたとき、勝敗の見出しから見える（#79）", () => {
  it("開いた直後のフォーカスは勝敗の見出しで、ボタンではない。ページの先頭へ戻す", async () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    await mount();
    await click("前回の祭りの結果");
    const active = document.activeElement as HTMLElement;
    expect(active.tagName).toBe("H1");
    expect(active.textContent).toBe("祭りは成功！");
    expect(scrollTo).toHaveBeenCalledWith(0, 0);
  });

  it("表示し直しても（通信の失敗で理由が出るなど）、フォーカスと先頭への移動は繰り返さない", async () => {
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    current = ongoing;
    await mount();
    await click("街からトップへ");
    await click("前回の祭りの結果");
    expect(scrollTo).toHaveBeenCalledTimes(1);
    const resume = [...host.querySelectorAll("button")].find((b) => b.textContent === "続きから遊ぶ →")!;
    resume.focus();
    fetchMock.mockImplementationOnce(async () => { throw new TypeError("offline"); });
    await act(async () => { resume.click(); });
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("サーバーに接続できませんでした");
    expect(document.activeElement).toBe(resume);
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it("結果が無いときは、その案内にフォーカスする", async () => {
    vi.stubGlobal("scrollTo", vi.fn());
    resultReply = async () => json({}, 404);
    await mount();
    await click("前回の祭りの結果");
    expect((document.activeElement as HTMLElement).textContent).toBe("終わった街がまだありません。");
  });

  it("読み込みに失敗したときは、その案内にフォーカスする", async () => {
    vi.stubGlobal("scrollTo", vi.fn());
    resultReply = async () => { throw new TypeError("offline"); };
    await mount();
    await click("前回の祭りの結果");
    expect((document.activeElement as HTMLElement).getAttribute("role")).toBe("alert");
  });
});

// #88：失敗が遅れて返ると（実際の通信では必ずそう）、押したボタンが通信中に押せなくなった時点でフォーカスが body へ落ちていた
describe("結果画面のボタンの通信が遅れて失敗したとき（#88）", () => {
  // 失敗を遅らせる：通信中の画面（押したボタンが「街を準備しています…」になる）を一度描画させてから失敗を返す
  function failLater(match: (url: string, init?: RequestInit) => boolean) {
    let fail!: () => void;
    const pending = new Promise<never>((_, reject) => { fail = () => reject(new TypeError("offline")); });
    const original = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url: string, init?: RequestInit) => (match(url, init) ? pending : original(url, init)));
    return async () => {
      // 通信中のまま、実際の時間を少し進める（押せなくなったボタンからフォーカスを外す処理は、この間に動く）
      await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
      await act(async () => { fail(); await pending.catch(() => {}); });
      fetchMock.mockImplementation(original);
    };
  }
  const primary = () => host.querySelector<HTMLButtonElement>(".actions .btn.primary")!;
  const playthroughGets = () => fetchMock.mock.calls.filter(([url, init]) => url === "/api/v1/playthrough" && init?.method !== "POST").length;
  const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === "POST").length;

  it("「続きから遊ぶ」：失敗のあともフォーカスはボタンにあり、理由を読めて、押し直すと街へ戻れる", async () => {
    current = ongoing;
    await mount();
    await click("街からトップへ");
    await click("前回の祭りの結果");
    const button = primary();
    expect(button.textContent).toBe("続きから遊ぶ →");
    button.focus();
    const fail = failLater((url, init) => url === "/api/v1/playthrough" && init?.method !== "POST");
    const before = playthroughGets();
    await act(async () => { button.click(); });
    expect(primary().textContent).toBe("街を準備しています…");
    expect(document.activeElement).toBe(primary()); // 通信中もフォーカスは落ちない
    await act(async () => { primary().click(); }); // 通信中にもう一度押しても
    expect(playthroughGets() - before).toBe(1); // 二重には送らない
    await fail();
    const alert = host.querySelector('[role="alert"]')!;
    expect(alert.textContent).toContain("サーバーに接続できませんでした");
    expect(document.activeElement).toBe(primary()); // body へ落ちない
    expect(primary().getAttribute("aria-describedby")).toBe(alert.id); // フォーカスのあるボタンから理由を読める
    expect(primary().textContent).toBe("続きから遊ぶ →");
    await act(async () => { primary().click(); }); // 押し直せる
    expect(host.querySelector("[data-time-index]")).not.toBeNull();
  });

  it("「もう一度遊ぶ」：失敗のあともフォーカスはボタンにあり、二重には送らず、押し直せる", async () => {
    await mount();
    await click("前回の祭りの結果");
    const button = primary();
    expect(button.textContent).toBe("もう一度遊ぶ →");
    button.focus();
    const fail = failLater((_, init) => init?.method === "POST");
    await act(async () => { button.click(); });
    expect(document.activeElement).toBe(primary());
    await act(async () => { primary().click(); });
    expect(posts()).toBe(1);
    await fail();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("サーバーに接続できませんでした");
    expect(document.activeElement).toBe(primary());
    await act(async () => { primary().click(); });
    expect(posts()).toBe(2);
    expect(host.textContent).toContain("着せ替えからトップへ");
  });
});
