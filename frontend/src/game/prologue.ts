// 街に入る前の短いプロローグ。新しい街を始めたときだけ出す（続きからは resumeLine の1行だけ）。
// 文章は住民の設定（backend/config/residents.yml）に合わせる：Tetsu（b）が参加しなかったのは昨年の祭りの「準備」（e1）で、
// Ren（a）はそれを覚えているが、理由（e2・急な家族の用事）は知らない。設定を変えたら、ここも直す（prologue.test.ts が確かめる）
import { day, PARTS } from "./time-slot";

export type Intro = "new" | "resume" | null; // 街へ入るときの見せ方。null は何も出さない
export const PROLOGUE: readonly (readonly string[])[] = [
  ["去年の祭りの準備に、Tetsuは来なかった。"],
  ["Renは、そのことをまだ覚えている。", "Tetsuがどう思っているのかは、まだ知らない。"],
  ["今年の祭りまで、あと5日。", "あなたが放てる蝶は、3回だけ。"],
  ["誰に、何を伝えよう。"]
];
export const PROLOGUE_GO = "まずは、話を聞きにいく →";
export const FIRST_HINT = "近くのRenに話しかけてみよう。"; // 誰かと話すか、時間帯を進めるまでの、ただ1つの案内
export const PROLOGUE_FADE_MS = 900; // styles.css の .prologue.leaving と同じ
export const RESUME_NOTE_MS = 3500;

export const resumeLine = (s: { timeIndex: number }) => `${day(s.timeIndex)}日目・${PARTS[s.timeIndex % 3]} — 街の続きを始める`;
