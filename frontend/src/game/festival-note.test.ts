// 2026-12-19 試遊の指摘：祭りの準備が 0 のまま進まず、何をすると増えるのか・いま増えたのかが分からなかった。
// 準備が増えるのは、住民の「準備をする」（worked）が成立したときだけ（Rails の TimeSlotProcessor）。画面はその事実だけを書く
import { describe, expect, it } from "vitest";
import type { TimeSlotEvent } from "../api/time-slot";
import { FESTIVAL_GUIDE, festivalNote } from "./festival-note";
import { actionLabel } from "./action-label";

const ev = (kind: string, actorKey: string, targetKey: string | null = null) => ({ kind, actorKey, targetKey, factKey: null }) as TimeSlotEvent;

describe("時間帯を進めた後：誰の行動で、準備がいくつ進んだか", () => {
  it("準備をした住民の名前と、増えた数を出す", () => {
    expect(festivalNote([ev("worked", "a")])).toMatchObject({ gained: 1, text: "祭りの準備 +1（Ren）" });
    expect(festivalNote([ev("invited", "a", "c"), ev("worked", "a"), ev("worked", "b")])).toMatchObject({ gained: 2, text: "祭りの準備 +2（Ren・Tetsu）" });
  });
  it("誘い・相談・承諾だけでは増えないので、増えたとは書かない", () => {
    const n = festivalNote([ev("invited", "a", "c"), ev("accepted", "c", "a"), ev("consulted", "c", "a")]);
    expect(n.gained).toBe(0);
    expect(n.text).toContain("変わらず");
    expect(n.text).not.toContain("+");
  });
  it("最初の案内は、増える条件と介入の役割を書き、プレイヤーが直接増やせるとは書かない", () => {
    expect(FESTIVAL_GUIDE).toContain("住民が準備をすると進みます");
    expect(FESTIVAL_GUIDE).toContain("きっかけ");
  });
});

describe("操作ボタン：誰と話すか・何をするかを、ボタンに書く", () => {
  it("近くに相手がいれば名前を出し、いなければ今までどおり「話す」", () => {
    expect(actionLabel("talk", "Yuki")).toBe("Yukiと話す");
    expect(actionLabel("look", "後輪")).toBe("後輪を調べる");
    expect(actionLabel("use", "作業台")).toBe("作業台を使う");
    expect(actionLabel("talk", null)).toBe("話す");
  });
});
