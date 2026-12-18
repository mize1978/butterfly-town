// 街の3人の住民（#31）。どこにいるかは Rails が確定した location_key をそのまま使い、画面は日課や移動の予定を持たない。
// 画面が決めるのは「その場所のどの立ち位置に描くか」と「街の絵にいない住民をどう書くか」だけ。
// 住民の表示名：内部の key（residents.yml の a・b・c）はそのまま、プレイヤーに見える名前は a＝Ren・b＝Tetsu・c＝Yuki。
// 名札・会話・介入・出来事・結果・振り返りは、すべて residentName を通して書く（Rails の residents.yml の name と同じ）
import type { ResidentState } from "../api/playthrough";
import type { Point, Town } from "../core/world";

export type PlacedResident = { key: string; name: string; pos: Point }; // 街の絵の上に描く住民
export type AwayResident = { key: string; name: string; where: string }; // 街の絵にいない住民（家・場所不明）

export const RESIDENT_NAMES: Readonly<Record<string, string>> = { a: "Ren", b: "Tetsu", c: "Yuki" };
export const residentName = (key: string) => RESIDENT_NAMES[key] ?? key; // 知らない key はそのまま（推測で名前を付けない）
export const UNKNOWN_PLACE = "場所不明";
const byKey = (a: ResidentState, b: ResidentState) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);

// 同じ場所の住民は、住民キーの順に立ち位置を前から割り当てる（API の並び順が変わっても入れ替わらない）。
// 家（offstage）にいる住民は描かず、その呼び方で返す。地図に無い場所のキーは推測で描かず「場所不明」にする
export function placeResidents(town: Town, residents: readonly ResidentState[]): { onMap: PlacedResident[]; away: AwayResident[] } {
  const onMap: PlacedResident[] = [], away: AwayResident[] = [];
  const used = new Map<string, number>();
  for (const r of [...residents].sort(byKey)) {
    const name = residentName(r.key), loc = r.locationKey;
    const place = Object.hasOwn(town.places, loc) ? town.places[loc] : null;
    if (place) {
      const i = used.get(loc) ?? 0;
      used.set(loc, i + 1);
      const stand = place.stands[i];
      // 立ち位置が足りない（住民が増えたのに地図を直していない）ときは重ねて描かず、場所の名前だけ出す
      if (stand) onMap.push({ key: r.key, name, pos: { ...stand } });
      else away.push({ key: r.key, name, where: place.name });
    } else {
      away.push({ key: r.key, name, where: Object.hasOwn(town.offstage, loc) ? town.offstage[loc] : UNKNOWN_PLACE });
    }
  }
  return { onMap, away };
}

// 地図の印：近くに立つ住民（同じ場所）は、札が重ならないよう1つの印にまとめる
const SAME_PLACE = 300;
export function residentMarks(onMap: readonly PlacedResident[]): { label: string; at: Point }[] {
  const groups: PlacedResident[][] = [];
  for (const r of onMap) {
    const g = groups.find((g) => g.some((o) => Math.hypot(o.pos.x - r.pos.x, o.pos.y - r.pos.y) < SAME_PLACE));
    if (g) g.push(r); else groups.push([r]);
  }
  return groups.map((g) => ({
    label: g.map((r) => r.name).join("・"),
    at: { x: g.reduce((s, r) => s + r.pos.x, 0) / g.length, y: g.reduce((s, r) => s + r.pos.y, 0) / g.length }
  }));
}

export const awayLine = (r: AwayResident) => `${r.name}：${r.where}`;

// 住民との会話の見出し（#32）。返事はいまは決まった返事で、実LLM（#30）にはまだつないでいない
export const talkTitle = (name: string) => `${name}との会話（決まった返事・AI未接続）`;

const TALK_ONCE = "話を聞くだけで、住民の記憶や行動は変わりません。話題を選ぶと、この時間帯の会話を1回使います。";

// 住民との会話の見出し・印・説明（#30・#32）。住民の行動判断と会話の返事が、それぞれ AI か決まった文かを分けて書く
export function talkLabels(name: string, aiDecisions: boolean, aiConversation = false) {
  if (aiConversation) {
    return {
      title: `${name}との会話（返事はAI）`,
      badge: aiDecisions ? "会話の返事・行動の判断ともAI" : "会話の返事はAI・行動の判断は決まった応答",
      about: `会話の返事はAI（実LLM）が、この住民の性格と記憶から作ります（「部品のこと」の答えは決まったヒントです）。${aiDecisions ? "住民の行動の判断（時間帯を進めたとき）もAIが行います。" : "住民の行動の判断（時間帯を進めたとき）は決まった応答です。"}${TALK_ONCE}返事を作れなかったときは、会話の回数を使いません。`
    };
  }
  if (!aiDecisions) {
    return {
      title: talkTitle(name), badge: "決まった返事・AI未接続",
      about: "決まった返事です（AIの返答ではありません）。話を聞くだけで、住民の記憶や行動は変わりません。話題を選ぶと、この時間帯の会話を1回使います。"
    };
  }
  return {
    title: `${name}との会話（会話は決まった返事）`, badge: "会話は決まった返事・行動の判断はAI",
    about: "会話の返事は決まった文です（AIの返答ではありません）。住民の行動の判断（時間帯を進めたとき）はAIが行います。話を聞くだけで、住民の記憶や行動は変わりません。話題を選ぶと、この時間帯の会話を1回使います。"
  };
}
