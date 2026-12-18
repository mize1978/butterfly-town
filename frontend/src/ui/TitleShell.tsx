// 街のほかの画面（トップ・登録・ログイン・遊び方・規約・着せ替え・結果）に共通の背景：街の絵を画面いっぱいに敷き、中央にカード（children）を置く。
// App がどの画面も同じこの部品で包むので、カードだけが切り替わり、絵・川の流れは作り直されない。
// 背景の川だけ、ゆったり流れて見せる（右下のボタンでオン・オフ。オフでは元の静止画）
import { useCallback, useState, type ReactNode } from "react";
import { initialWaterOn, saveWaterOn, TitleWater } from "../title/TitleWater";
import { SoundButton } from "./SoundButton";

export function TitleShell({ children }: { children?: ReactNode }) {
  const [water, setWater] = useState(initialWaterOn);
  const [unavailable, setUnavailable] = useState(false); // 描画できない環境では静止画で表示していることを示す
  const toggle = () => setWater((on) => { saveWaterOn(!on); return !on; });
  const onUnavailable = useCallback(() => setUnavailable(true), []);

  return (
    <div className="title-screen">
      <div className="title-visual" role="img" aria-label="街祭りの通りの風景">
        <TitleWater on={water && !unavailable} onUnavailable={onUnavailable} />
      </div>
      {children}
      <div className="title-toggles">
        <SoundButton className="btn small" />
        {unavailable
          ? <button type="button" className="btn small water-toggle" disabled title="この環境では水の動きを表示できないため、静止画で表示しています">水の動き：利用できません</button>
          : <button type="button" className="btn small water-toggle" aria-pressed={water} onClick={toggle}>水の動き：{water ? "オン" : "オフ"}</button>}
      </div>
    </div>
  );
}
