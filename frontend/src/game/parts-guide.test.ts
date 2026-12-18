// 部品の置き場所と案内の呼び方をそろえる（2026-12-19 みぜ：「裏道」「西の下り道」と案内されるが、絵では「商店の並びの上の道」）
import { describe, expect, it } from "vitest";
import { TOWN } from "../test/town";
import { allowed } from "../core/world";
import { accept, PART_HINTS, PART_IDS, PARTS, shopReply, START } from "./errand";
import { SORA } from "./fixed-npcs";
import { LANDMARKS, nextStop, stopHint } from "./landmarks";

describe("部品の案内", () => {
  it("部品は4つとも、商店の並びの上の道にある", () => {
    for (const id of PART_IDS) {
      const { x, y } = PARTS[id].pos;
      expect(y, id).toBeLessThan(200); // 商店の屋根（y 176〜）より上
      expect(x).toBeGreaterThan(1150); expect(x).toBeLessThan(2550);
      expect(allowed(TOWN, x, y)).toBe(true);
    }
  });

  it("どの案内も「上の道」「商店の左の坂道」と呼び、「裏道」「西の下り道」とは言わない", () => {
    const taken = accept(START), some = { ...taken.next, collected: PART_IDS.slice(0, 1) }, all = { ...taken.next, collected: PART_IDS };
    const texts = [taken.message, ...[START, taken.next, some, all].flatMap((r) => shopReply(r).lines.map((l) => l.text)), ...Object.values(PART_HINTS),
      ...SORA.lines.map((l) => l.text), ...LANDMARKS.map((l) => l.name), stopHint(TOWN.spawn, taken.next)!, ...PART_IDS.map((id) => PARTS[id].where)];
    for (const t of texts) expect(t).not.toMatch(/裏道|下り道|西|の裏/);
    for (const t of [taken.message, shopReply(START).lines.at(-1)!.text, SORA.lines[0].text]) { expect(t).toContain("上の道"); expect(t).toContain("坂道"); }
    expect(nextStop(taken.next)!.name).toBe("上の道の入口（商店の左の坂道）");
  });
});
