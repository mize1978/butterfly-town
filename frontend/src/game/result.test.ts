import { describe, expect, it } from "vitest";
import type { FestivalResult } from "../api/result";
import { interventionLines, relationshipChanges, timeline, verdict } from "./result";

const ev = (timeIndex: number, kind: string, actorKey: string, targetKey: string | null = null, extra = {}) =>
  ({ timeIndex, kind, actorKey, targetKey, factKey: null, ...extra });

const base: FestivalResult = {
  result: "success", festivalProgress: 8, successProgress: 7, timeSlots: 15, interventionsUsed: 2,
  events: [
    ev(0, "rumored", "player", "a", { factKey: "e2" }),
    ev(1, "gathering_announced", "player", null, { place: "plaza", at: 3 }),
    ev(1, "invited", "a", "b"),
    ev(2, "accepted", "b", "a"),
    ev(2, "worked", "a"),
    ev(3, "gathering_held", "player", null, { place: "plaza", attendees: ["b", "c"] }),
    ev(4, "consulted", "c", "a"),
    ev(5, "moved", "b", null, { moveTo: "shop" }),
    ev(6, "declined", "c", "b")
  ]
};

describe("振り返り（#34）：勝敗", () => {
  it("成功・失敗と、進み具合と成功ラインを出す", () => {
    expect(verdict(base)).toEqual({ success: true, title: "祭りは成功！", detail: "祭りの準備 8（成功ライン 7）" });
    expect(verdict({ ...base, result: "failure", festivalProgress: 6 })).toEqual({ success: false, title: "祭りは失敗…", detail: "祭りの準備 6（成功ライン 7）" });
  });
});

describe("振り返り（#34）：介入（#33 から引き継ぎ）", () => {
  it("うわさ・集まりの告知・開催結果を、時間帯つきで順に出す", () => {
    expect(interventionLines(base)).toEqual([
      "1日目の朝：Renにうわさを流した",
      "1日目の昼：広場で2日目の朝に集まりがあると告知した",
      "2日目の朝：広場で集まりが開かれた（来たのはTetsu・Yuki）"
    ]);
  });

  it("うわさの文に、中身（事実）も、相手がもう知っていたかも出さない", () => {
    const line = interventionLines(base)[0];
    expect(line).not.toMatch(/e2|家族|用事|知って/);
  });

  it("介入しなかったときは空", () => {
    expect(interventionLines({ ...base, events: base.events.filter((e) => e.actorKey !== "player") })).toEqual([]);
  });
});

describe("振り返り（#34）：出来事", () => {
  it("出来事のあった時間帯ごとに、時間帯の順で文を並べる", () => {
    const t = timeline(base);
    expect(t.map((s) => s.label)).toEqual(["1日目の朝", "1日目の昼", "1日目の夜", "2日目の朝", "2日目の昼", "2日目の夜", "3日目の朝"]);
    expect(t[1].lines).toEqual(["広場で2日目の朝に集まりがあると告知した", "RenがTetsuを準備に誘った"]);
  });
});

describe("振り返り（#34）：関係の変化（住民どうしの出来事を組ごとに）", () => {
  it("誘った・受けた・断った・相談した・伝えたを、住民の組ごとに時間帯の順でまとめる（介入・作業・移動は入れない）", () => {
    expect(relationshipChanges(base)).toEqual([
      { pair: "Ren・Tetsu", lines: ["1日目の昼：RenがTetsuを準備に誘った", "1日目の夜：TetsuがRenの誘いを受けた"] },
      { pair: "Ren・Yuki", lines: ["2日目の昼：YukiがRenに相談した"] },
      { pair: "Tetsu・Yuki", lines: ["3日目の朝：YukiがTetsuの誘いを断った"] }
    ]);
  });

  it("住民どうしのやり取りが無ければ空", () => {
    expect(relationshipChanges({ ...base, events: [ev(2, "worked", "a")] })).toEqual([]);
  });
});
