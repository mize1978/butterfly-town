// スクーター修理の依頼と修理の進み具合（#45 で Session から分けた・保存しない）。
// errand.ts の操作（accept・collect・place など）を渡して進める。合わない操作は状態を変えず、理由の文を返す
import { START, type Outcome, type Repair } from "./errand";

export class ErrandState {
  private state: Repair = START;

  get repair() { return this.state; }

  act(op: (r: Repair) => Outcome): Outcome {
    const out = op(this.state);
    if (out.ok) this.state = out.next;
    return out;
  }
}
