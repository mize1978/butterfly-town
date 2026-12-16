// 利用規約・プライバシーポリシー・問い合わせ導線・ファビコン（本リリース前・2026-12-16）。
// プライバシーポリシーは「いまの実装で実際に扱っている情報」と合っていること（書いていない情報を集めない・集めている情報を書き漏らさない）
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CONTACT_URL, LegalBody, LegalScreen, PRIVACY, TERMS } from "./LegalScreen";

const FORM_URL = "https://docs.google.com/forms/d/e/1FAIpQLSc12rJ9qJtZcN6msOKz6Ufk55zzuzcRXB7xAEbC9p6Cqx54XA/viewform";
import { TitleScreen } from "./TitleScreen";

type Fs = { readFileSync(path: URL, encoding?: "utf8"): string; existsSync(path: URL): boolean };
const fs = (globalThis as unknown as { process: { getBuiltinModule(id: string): unknown } }).process.getBuiltinModule("node:fs") as Fs;
const read = (rel: string) => fs.readFileSync(new URL(rel, import.meta.url), "utf8");
const textOf = (doc: typeof TERMS) => renderToStaticMarkup(createElement(LegalBody, { doc })).replace(/<[^>]+>/g, " ");

describe("プライバシーポリシー：いまの実装と合っている", () => {
  const privacy = textOf(PRIVACY);

  it("登録で扱うのはメールアドレスとパスワードで、パスワードはそのまま保存しないと書く", () => {
    expect(privacy).toContain("メールアドレス");
    expect(privacy).toContain("パスワードはそのままの形では保存しません");
  });

  it("ログインの記録に IP アドレスとブラウザの情報を残すと書く（sessions の ip_address・user_agent）", () => {
    expect(read("../../../backend/db/schema.rb")).toMatch(/t\.string "ip_address"[\s\S]*t\.string "user_agent"/);
    expect(privacy).toContain("IPアドレス");
    expect(privacy).toContain("ブラウザの種類");
  });

  it("Cookie は2つで、期限は最後に使ってから30日と書く（Guest::TTL・Session::TTL と同じ）", () => {
    expect(read("../../../backend/app/models/guest.rb")).toContain("TTL = 30.days");
    expect(read("../../../backend/app/models/session.rb")).toContain("TTL = 30.days");
    expect(privacy).toContain("Cookie");
    expect(privacy).toContain("30日");
  });

  it("ブラウザ内の保存（localStorage）は表示の設定だけと書く", () => {
    expect(privacy).toContain("水の動き");
    expect(privacy).toContain("歩き方の案内");
  });

  it("外部に送る先（Anthropic・Sentry・Render・Cloudflare）と、送らないものを書く", () => {
    for (const name of ["Anthropic", "Sentry", "Render", "Cloudflare"]) expect(privacy).toContain(name);
    expect(privacy).toContain("メールアドレスは送りません");
    expect(privacy).toContain("文章を自由に入力する欄はありません");
  });

  it("期限が過ぎても自動では消さないこと、削除は問い合わせで受けることを正直に書く", () => {
    expect(privacy).toContain("自動では削除していません");
    expect(privacy).toContain("お問い合わせ");
  });
});

describe("利用規約", () => {
  const terms = textOf(TERMS);
  it("卒業制作の試作版であること・AI の返事の正確さを保証しないこと・予告なく止まりうることを書く", () => {
    expect(terms).toContain("卒業制作");
    expect(terms).toContain("AI");
    expect(terms).toContain("予告なく");
  });
});

describe("問い合わせ導線（Google フォーム）", () => {
  it("窓口は Google フォーム（forms の URL だけを許す）", () => {
    if (CONTACT_URL !== null) expect(CONTACT_URL).toMatch(/^https:\/\/(docs\.google\.com\/forms\/|forms\.gle\/)/);
    const all = textOf(PRIVACY) + textOf(TERMS);
    expect(all).toContain("Googleフォーム");
    expect(all).not.toContain("GitHub の Issue");
    // 載せてよいメールアドレスは、確認のメールを送る窓口（support@mizely.jp）だけ（個人のアドレスは載せない）
    expect(all.replace(/support@mizely\.jp/g, "")).not.toMatch(/@[a-z0-9-]+\.[a-z]/i);
  });

  it("トップから、利用規約・プライバシーポリシー・お問い合わせ（Google フォーム）へ行ける", () => {
    // トップの水の初期値は window.matchMedia を見る。テストは node で動くので、動きを減らす設定ありとして置く
    (globalThis as unknown as { window?: unknown }).window ??= { matchMedia: () => ({ matches: true }) };
    const html = renderToStaticMarkup(createElement(TitleScreen, { onGuest: () => {}, onHowTo: () => {}, onLastResult: () => {}, onTerms: () => {}, onPrivacy: () => {} }));
    expect(html).toContain("利用規約");
    expect(html).toContain("プライバシーポリシー");
    expect(html).toContain(`href="${FORM_URL}"`);
    expect(html).toContain(">お問い合わせ</a>");
    expect(html).not.toContain("準備中");
  });

  it("窓口の URL は本番の Google フォーム（回答者用）。新しいタブで開き、遷移元を渡さない", () => {
    expect(CONTACT_URL).toBe(FORM_URL);
    for (const html of [
      renderToStaticMarkup(createElement(TitleScreen, { onGuest: () => {}, onHowTo: () => {}, onLastResult: () => {}, onTerms: () => {}, onPrivacy: () => {} })),
      renderToStaticMarkup(createElement(LegalScreen, { doc: PRIVACY, onBack: () => {} }))
    ]) {
      expect(html).toContain(`href="${FORM_URL}" target="_blank" rel="noopener noreferrer"`);
      // 本文の「下の『お問い合わせ』」と同じ名前のリンクにする
      expect(html).toContain(">お問い合わせ</a>");
      expect(html).not.toContain("準備中");
    }
  });
});

describe("運営者と削除の依頼", () => {
  it("規約：見出し「規約の変更とお問い合わせ」・免責と規約の変更は決めた文にする", () => {
    const h = TERMS.sections.map((x) => x.heading);
    expect(h).toContain("規約の変更とお問い合わせ");
    expect(h).not.toContain("規約の変更");
    const t = textOf(TERMS);
    expect(t).toContain("本サービスは、動作の完全性や継続的な提供を保証するものではありません。本サービスの利用により損害が生じた場合、運営者は適用される法令に従って責任を負います。");
    expect(t).not.toContain("故意または重大な過失");
    expect(t).toContain("運営者は、法令に従い、本規約を変更することがあります。変更する場合は、変更内容および適用開始日を、本サービス上で事前にお知らせします。");
    expect(t).not.toContain("このページに載せた時点から新しい規約が適用されます");
  });

  it("プライバシーポリシー：外部のサービスに Google（フォームと Workspace を問い合わせの受付・管理・返信に使う）を書く", () => {
    const ext = PRIVACY.sections.find((x) => x.heading === "外部のサービス")!.items.join("\n");
    expect(ext).toMatch(/^Google（/m);
    expect(ext).toContain("Googleフォーム");
    expect(ext).toContain("Google Workspace");
    expect(ext).toContain("受付・管理・返信");
  });

  it("サーバーの料金プランに左右される書き方（無料のサーバーで止まる）はしない", () => {
    expect(textOf(TERMS)).not.toContain("無料のサーバー");
    expect(textOf(TERMS)).not.toContain("1分ほど");
  });

  it("問い合わせの内容は、対応と改善に使い、必要がなくなったら削除する。窓口は株式会社 MizeLy の Google Workspace と書く", () => {
    for (const doc of [TERMS, PRIVACY]) {
      const t = textOf(doc);
      expect(t).toContain("お問い合わせへの対応およびサービスの改善に利用し、必要がなくなった時点で削除します");
      expect(t).toContain("株式会社MizeLy の Google Workspace");
      expect(t).not.toContain("対応が終わったら削除します");
    }
  });

  it("運営者は「みぜ」（個人）と書く", () => {
    expect(textOf(TERMS)).toContain("運営者：みぜ（個人）");
    expect(textOf(PRIVACY)).toContain("運営者：みぜ（個人）");
  });

  it("削除の依頼の受け方と本人確認（登録したメールアドレスへの確認メールと返信）を書く", () => {
    const privacy = textOf(PRIVACY);
    expect(privacy).toContain("登録したメールアドレス");
    expect(privacy).toContain("確認のメール");
    expect(privacy).toContain("返信");
    expect(privacy).toContain("消せないもの");
    expect(privacy).toContain("support@mizely.jp から"); // 確認のメールの送り元（なりすましと見分けられるように）
    expect(privacy).toContain("本人と確認できたら、速やかに削除します");
    expect(privacy).not.toMatch(/\d+\s*日以内/); // 日数は書かない
  });

  it("ゲストの街は人を特定する情報を持たないため、本人確認ができないことを正直に書く", () => {
    expect(read("../../../backend/db/schema.rb")).toMatch(/create_table "guests"[\s\S]*?token_digest/);
    expect(textOf(PRIVACY)).toContain("ゲストの街は、誰のものかを確かめられない");
  });
});

describe("ファビコン", () => {
  it("空の data: ではなく、蝶の SVG を指す", () => {
    const html = read("../../index.html");
    expect(html).not.toContain('href="data:,"');
    expect(html).toContain('<link rel="icon" href="/favicon.svg" type="image/svg+xml">');
    const svg = read("../../public/favicon.svg");
    expect(svg).toMatch(/^<svg [^>]*viewBox="0 0 64 64"/);
  });
});
