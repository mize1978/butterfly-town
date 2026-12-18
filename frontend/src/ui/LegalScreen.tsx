// 利用規約・プライバシーポリシー（本リリース前・2026-12-16 下書き。同日、Google フォーム・運営者「みぜ」・削除の依頼の手順を追記）。トップの下のリンクから開く。
// プライバシーポリシーは、いまの実装で実際に扱っている情報だけを書く（legal.test.ts が Rails の設定と照らし合わせる）。
// 扱う情報を増やしたら、ここも直す。問い合わせは個人のメールアドレスを出さず、Google フォームで受ける
import { useStartAtTop, WideCard } from "./WideCard";

// 問い合わせの Google フォーム（回答者用の URL）。null にすると、画面には「準備中」と出す
export const CONTACT_URL: string | null = "https://docs.google.com/forms/d/e/1FAIpQLSc12rJ9qJtZcN6msOKz6Ufk55zzuzcRXB7xAEbC9p6Cqx54XA/viewform";

export type LegalDoc = { title: string; updated: string; intro: string; sections: { heading: string; items: string[] }[] };

const OPERATOR = "運営者：みぜ（個人）";
const CONTACT_ITEM = "お問い合わせは、Googleフォーム（下の「お問い合わせ」）で受け付けます。問い合わせの窓口（フォームと support@mizely.jp）には、株式会社MizeLy の Google Workspace を利用しています（本サービスの運営者は、みぜ個人です）。フォームに書いた内容は、お問い合わせへの対応およびサービスの改善に利用し、必要がなくなった時点で削除します。";

export const TERMS: LegalDoc = {
  title: "利用規約",
  updated: "2026年12月19日 制定",
  intro: "この規約は、Butterfly Town（以下「本サービス」）を使うときの決まりです。本サービスを使った時点で、この規約に同意したものとします。",
  sections: [
    { heading: "本サービスについて", items: [
      "本サービスは、プログラミングスクール RUNTEQ の卒業制作として個人が開発・公開している試作版のゲームです。無料で遊べます。",
      OPERATOR,
      "登録しなくても、ゲストとして遊べます。登録（メールアドレスとパスワード）は任意です。"
    ] },
    { heading: "AI について", items: [
      "住民の行動の判断と会話の返事は、AI（Anthropic の Claude）が作ります。AI の返事は物語の中の発言であり、内容の正確さや適切さは保証しません。",
      "AI の利用には月ごとの予算の上限があり、上限に達したときなどは、一時的に遊べなくなることがあります。"
    ] },
    { heading: "禁止すること", items: [
      "本サービスや、ほかの利用者に迷惑をかける行為（大量の自動アクセス、不正なアクセス、他人になりすましての登録など）。",
      "法令や公序良俗に反する行為。"
    ] },
    { heading: "サービスの変更・停止", items: [
      "本サービスは、予告なく内容を変えたり、止めたり、終えたりすることがあります。",
      "保存した街の進行やアカウントの情報が、不具合や停止によって失われることがあります。"
    ] },
    { heading: "免責", items: [
      "本サービスは、動作の完全性や継続的な提供を保証するものではありません。本サービスの利用により損害が生じた場合、運営者は適用される法令に従って責任を負います。"
    ] },
    { heading: "規約の変更とお問い合わせ", items: [
      "運営者は、法令に従い、本規約を変更することがあります。変更する場合は、変更内容および適用開始日を、本サービス上で事前にお知らせします。",
      CONTACT_ITEM
    ] }
  ]
};

export const PRIVACY: LegalDoc = {
  title: "プライバシーポリシー",
  updated: "2026年12月19日 制定",
  intro: "Butterfly Town（以下「本サービス」）で扱う情報と、その使い方です。本サービスは、ゲームを動かすのに必要な情報だけを扱います。",
  sections: [
    { heading: "運営者", items: [OPERATOR] },
    { heading: "扱う情報", items: [
      "登録する場合：メールアドレスとパスワード。パスワードはそのままの形では保存しません（元に戻せない形に変えて保存します）。",
      "ログインの記録：ログインしたときの IPアドレスと、ブラウザの種類（User-Agent）。",
      "ゲームの進行：時間帯・住民の記憶・出来事・介入・結果など、遊んだ街の状態。",
      "サーバーの記録：アクセスがあったときの日時・IPアドレス・開いたページなど（不具合の調べや、不正なアクセスの対策に使います）。"
    ] },
    { heading: "Cookie とブラウザ内の保存", items: [
      "Cookie は2つ使います。ゲストの街を見分けるためのものと、ログインを保つためのものです。どちらも最後に使ってから30日で切れます。広告や、ほかのサイトでの追跡には使いません。",
      "ブラウザ内（localStorage）には、トップの水の動きのオン・オフと、歩き方の案内を見たかどうかだけを保存します。"
    ] },
    { heading: "使い道", items: [
      "ゲームを動かすこと、ログインを保つこと、不具合を直すこと、不正なアクセスを防ぐことに使います。",
      "法令で求められる場合を除き、ほかの人や会社に売ったり渡したりしません。"
    ] },
    { heading: "外部のサービス", items: [
      "Anthropic（AI）：住民の判断と会話の返事を作るために、ゲームの中の情報（住民の性格・記憶・出来事、選んだ話題）を送ります。メールアドレスは送りません。会話は話題を選ぶ形で、文章を自由に入力する欄はありません。",
      "Sentry（エラー監視）：不具合が起きたときに、エラーの内容を送ります。利用者の情報・Cookie・IPアドレス・入力した内容は送らない設定にしています。",
      "Render（サーバー）と Cloudflare（通信の中継）：本サービスの置き場所と通信の通り道として、アクセスの情報が通ります。",
      "Google（問い合わせの窓口）：お問い合わせの受付・管理・返信に、Googleフォームと Google Workspace（株式会社MizeLy のもの）を利用しています。フォームに書いた内容と、やり取りしたメールは Google に保存されます。"
    ] },
    { heading: "保存の期間", items: [
      "いまの試作版では、Cookie の期限（30日）が過ぎた後も、街の進行やアカウントの情報を自動では削除していません。削除は、次の依頼を受けて運営者が手で行います。"
    ] },
    { heading: "削除の依頼", items: [
      "登録したアカウントの削除は、お問い合わせのGoogleフォームから依頼してください。フォームには、登録したメールアドレスと「削除を希望すること」を書いてください（パスワードは書かないでください）。",
      "本人確認：運営者（support@mizely.jp から）が、その登録したメールアドレスあてに確認のメールを送ります。そのメールへの返信で本人と確認できたら、速やかに削除します。返信がない場合は削除しません。",
      "削除するもの：アカウント（メールアドレスとパスワードを変えた値）と、ログインの記録（IPアドレス・ブラウザの種類）。削除が終わったら、同じメールアドレスへお知らせします。",
      "消せないもの：サーバーの記録（Render）と、エラーの記録（Sentry）は、それぞれのサービスの保存期間が過ぎると消えます。個別には削除できません。",
      "ゲストの街は、誰のものかを確かめられないため（メールアドレスなど人を特定する情報を持たず、Cookie だけで見分けています）、個別の削除の依頼は受け付けられません。ブラウザの Cookie を削除すると、その街には戻れなくなります。"
    ] },
    { heading: "変更とお問い合わせ", items: [
      "扱う情報や使い方を変えたときは、このページを更新します。",
      CONTACT_ITEM
    ] }
  ]
};

export function LegalBody({ doc }: { doc: LegalDoc }) {
  return (
    <>
      <p className="note">{doc.updated}</p>
      <p>{doc.intro}</p>
      {doc.sections.map((s) => (
        <section key={s.heading} className="legal-section">
          <h2>{s.heading}</h2>
          <ul>{s.items.map((i) => <li key={i}>{i}</li>)}</ul>
        </section>
      ))}
    </>
  );
}

export function LegalScreen({ doc, onBack }: { doc: LegalDoc; onBack: () => void }) {
  useStartAtTop();
  return (
    <WideCard label={doc.title} className="legal" footer={
      <div className="actions">
        {CONTACT_URL
          ? <a className="btn" href={CONTACT_URL} target="_blank" rel="noopener noreferrer">お問い合わせ</a>
          : <button type="button" className="btn" disabled>お問い合わせ（準備中）</button>}
        <button type="button" className="btn" onClick={onBack} autoFocus>トップへ戻る</button>
      </div>
    }>
      <h1 className="lead">{doc.title}</h1>
      <LegalBody doc={doc} />
    </WideCard>
  );
}
