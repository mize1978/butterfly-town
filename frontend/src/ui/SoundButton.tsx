import { useBgm } from "../audio/bgm";

export function SoundButton({ className }: { className: string }) {
  const { text, on, toggle } = useBgm();
  return <button type="button" className={className} aria-pressed={on} onClick={toggle}>{text}</button>;
}
