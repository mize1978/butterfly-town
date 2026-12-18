// 新しい街を始めたときのプロローグ。街の景色を少し暗くして、中央に文章を出す。
// 押すと文章がゆっくり消えて街を操作できる。動きを減らす設定では、待たずに切り替える
import { useEffect, useRef, useState } from "react";
import { PROLOGUE, PROLOGUE_FADE_MS, PROLOGUE_GO } from "../game/prologue";
import { dialogKeys } from "./dialog";

export function Prologue({ onDone }: { onDone: () => void }) {
  const [leaving, setLeaving] = useState(false);
  const panel = useRef<HTMLDivElement>(null);
  const done = useRef(onDone);
  done.current = onDone;
  const go = () => {
    if (leaving) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) onDone();
    else setLeaving(true);
  };
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => done.current(), PROLOGUE_FADE_MS);
    return () => clearTimeout(t);
  }, [leaving]);

  return (
    <div className={`prologue${leaving ? " leaving" : ""}`} role="dialog" aria-modal="true" aria-label="プロローグ" aria-describedby="prologue-text" ref={panel} onKeyDown={dialogKeys(panel, go)}>
      <div className="prologue-inner">
        <div id="prologue-text">{PROLOGUE.map((lines) => <p key={lines[0]}>{lines.map((l) => <span key={l}>{l}</span>)}</p>)}</div>
        <button type="button" className="btn" onClick={go} autoFocus>{PROLOGUE_GO}</button>
      </div>
    </div>
  );
}
