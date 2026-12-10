import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

declare const process: { env: Record<string, string | undefined>; getBuiltinModule(id: "node:fs"): { existsSync(p: URL): boolean } }; // @types/node を入れずに環境変数と fs だけ使う

// 開発サーバー：http://127.0.0.1:4200 。/api は Rails（Docker Compose の web、127.0.0.1:3100）へ中継する。
// 中継先は API_ORIGIN で変えられる
// 背景（街全体の絵）の拡張子。完成の絵は軽くした WebP（town.webp）を使い、無ければ PNG（ビルド時の仮素材は PNG だけ）。
// ビルド・開発サーバーの起動時に public/art を見て決める（src/game/art.ts の __BG_EXT__）
const BG_EXT = process.getBuiltinModule("node:fs").existsSync(new URL("./public/art/town.webp", import.meta.url)) ? "webp" : "png";

export default defineConfig({
  plugins: [react()],
  define: { __BG_EXT__: JSON.stringify(BG_EXT) },
  server: {
    host: "127.0.0.1",
    port: 4200,
    strictPort: true,
    // Host は書き換えない（changeOrigin: false）。Rails は Sec-Fetch-Site の無い接続（LAN の http など）では、
    // Origin と自分の URL（Host から作る）を比べて他サイトからの登録・ログインを拒否するため（#35）
    proxy: { "/api": { target: process.env.API_ORIGIN ?? "http://127.0.0.1:3100", changeOrigin: false } }
  },
  test: {
    include: ["src/**/*.test.ts"], environment: "node",
    // カバレッジ（npm run coverage）。描画（Phaser）と画面（React）は単体テストの対象外なので、判断の部分（core・game・api）だけを数える
    coverage: { provider: "v8", include: ["src/core/**", "src/game/**", "src/api/**"], exclude: ["**/*.test.ts"], reporter: ["text-summary", "html"] }
  }
});
