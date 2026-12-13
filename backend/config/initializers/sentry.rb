# 本番のエラー監視（Sentry）。環境変数 SENTRY_DSN があるときだけ動かす（無ければ何も送らない。手元・テスト・CI も送らない）。
# - 送るのはエラーだけ（性能の計測＝tracing は使わない）
# - 利用者の情報・Cookie・URL のクエリ・リクエストの本文は送らない（sentry-ruby 7 の data_collection。明示しておく）
# - release は Render が入れるコミットの SHA（RENDER_GIT_COMMIT）。environment は SENTRY_ENVIRONMENT（無ければ Rails.env）
module ErrorMonitoring
  def self.setup(env)
    dsn = env["SENTRY_DSN"].presence or return false

    Sentry.init do |config|
      config.dsn = dsn
      config.environment = env["SENTRY_ENVIRONMENT"].presence || Rails.env
      config.release = env["RENDER_GIT_COMMIT"].presence
      config.breadcrumbs_logger = [ :active_support_logger ]
      config.traces_sample_rate = nil
      config.data_collection.user_info = false
      config.data_collection.cookies = false
      config.data_collection.url_query_params = false
      config.data_collection.http_bodies = []
      yield config if block_given?
    end
    true
  end
end

ErrorMonitoring.setup(ENV)
