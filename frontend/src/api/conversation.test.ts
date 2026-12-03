import { afterEach, describe, expect, it, vi } from "vitest";
import { parseConversation, sendConversation } from "./conversation";

const STATE = { status: "in_progress", time_index: 0, time_slots: 15, festival_progress: 0, interventions_left: 3, talk_available: false, residents: [] };
const CONV = { resident: "a", topic: "others", time_index: 0, lines: [{ speaker: "player", text: "ほかの住民のこと" }, { speaker: "a", text: "Bは去年の準備に来なかった。" }] };
const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status });

afterEach(() => vi.unstubAllGlobals());

describe("住民との会話（#32）の API", () => {
  it("会話の行を読む（話した住民・話題・時間帯・発言の順）", () => {
    expect(parseConversation(CONV)).toEqual({ resident: "a", topic: "others", timeIndex: 0, lines: [{ speaker: "player", text: "ほかの住民のこと" }, { speaker: "a", text: "Bは去年の準備に来なかった。" }] });
    expect(() => parseConversation({ ...CONV, lines: [{ speaker: "a" }] })).toThrow();
  });

  it("POST /api/v1/playthrough/conversations に JSON で送り、返事（201）と街の状態を返す", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ state: STATE, conversation: CONV }, 201));
    vi.stubGlobal("fetch", fetchMock);
    const r = await sendConversation({ resident: "a", topic: "others", requestId: "c-1" });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/v1/playthrough/conversations");
    expect(init).toMatchObject({ method: "POST", credentials: "same-origin" });
    expect(JSON.parse(init.body)).toEqual({ resident: "a", topic: "others", request_id: "c-1" });
    expect(r.ok).toBe(true);
    expect(r.conversation?.lines[1].text).toBe("Bは去年の準備に来なかった。");
    expect(r.state?.talkAvailable).toBe(false);
  });

  it("断られた（409）ときは理由と状態を返す", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ state: { ...STATE, talk_available: true }, error: "not_here" }, 409)));
    const r = await sendConversation({ resident: "b", topic: "festival", requestId: "c-2" });
    expect(r).toMatchObject({ ok: false, error: "not_here", conversation: null });
    expect(r.state?.talkAvailable).toBe(true);
  });
});
