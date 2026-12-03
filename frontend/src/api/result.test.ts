import { describe, expect, it } from "vitest";
import { parseResult } from "./result";

const ok = {
  result: "success", festival_progress: 8, success_progress: 7, time_slots: 15, interventions_used: 2,
  events: [
    { kind: "rumored", actor_key: "player", target_key: "a", fact_key: "e2", time_index: 0, payload: {} },
    { kind: "gathering_held", actor_key: "player", target_key: null, fact_key: null, time_index: 3, payload: { place: "plaza", attendees: ["b", "c"] } }
  ]
};

describe("振り返り（#34）の API の形", () => {
  it("勝敗・進み具合・成功ライン・介入の回数と、時間帯つきの出来事を読む", () => {
    const r = parseResult(ok);
    expect(r).toMatchObject({ result: "success", festivalProgress: 8, successProgress: 7, timeSlots: 15, interventionsUsed: 2 });
    expect(r.events.map((e) => [e.timeIndex, e.kind])).toEqual([[0, "rumored"], [3, "gathering_held"]]);
    expect(r.events[1]).toMatchObject({ place: "plaza", attendees: ["b", "c"] });
  });

  it("勝敗が success / failure 以外、数が整数でない、時間帯の無い出来事は受け付けない", () => {
    expect(() => parseResult({ ...ok, result: null })).toThrow();
    expect(() => parseResult({ ...ok, festival_progress: "8" })).toThrow();
    expect(() => parseResult({ ...ok, events: [{ ...ok.events[0], time_index: undefined }] })).toThrow();
  });
});
