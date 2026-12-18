// 操作ボタンの文：近くの相手・物の名前を入れる（「Yukiと話す」）。相手がいなければ動作だけ（「話す」）
const VERB = { look: ["を", "調べる"], use: ["を", "使う"], talk: ["と", "話す"] } as const;
export function actionLabel(kind: keyof typeof VERB, name: string | null): string {
  const [particle, verb] = VERB[kind];
  return name ? `${name}${particle}${verb}` : verb;
}
