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

  # 受信を確かめるための確認用イベント（固定の文だけ。リクエスト・利用者・Cookie・IP は入れない）
  TEST_EVENT_MESSAGE = "Sentry確認用（Rails）：SENTRY_SEND_TEST_EVENT=true のときに起動時に送る確認イベント（個人情報なし）".freeze

  # SENTRY_SEND_TEST_EVENT が "true" のときだけ、確認用イベントを1件送る。
  # Sentry が受け付けた（2xx）ときだけ「送信した」とログに書き、送れなければ例外の種類だけを書く（起動は止めない）。
  # 注意：起動のたびに送る（無料プランはスリープから起きるたびにも起動する）。受信を確かめたら環境変数を消す
  def self.send_test_event(env, logger: Rails.logger)
    return false unless env["SENTRY_SEND_TEST_EVENT"] == "true"
    unless Sentry.initialized?
      logger.warn("[sentry] SENTRY_SEND_TEST_EVENT=true ですが SENTRY_DSN が無いため、確認用イベントは送りません")
      return false
    end

    client = Sentry.get_current_client
    event = client.event_from_message(TEST_EVENT_MESSAGE)
    event.level = :info
    client.send_event(event) # 同期で送る。Sentry が 2xx 以外を返すと例外になる
    logger.info("[sentry] 確認用イベントを送信した（Sentry が受け付けた）：event_id=#{event.event_id}")
    true
  rescue StandardError => e
    logger.warn("[sentry] 確認用イベントを送れなかった：#{e.class}")
    false
  end

  # 起動時に呼ぶ。サーバーとして起動したときだけ、起動を待たせないよう別のスレッドで送る
  # （Docker の起動時の db:prepare やコンソールでは送らない）
  def self.send_test_event_on_boot(env, server: defined?(Rails::Server))
    return nil unless server && env["SENTRY_SEND_TEST_EVENT"] == "true"
    Thread.new { send_test_event(env) }
  rescue StandardError => e
    Rails.logger.warn("[sentry] 確認用イベントの送信を始められなかった：#{e.class}")
    nil
  end
end

ErrorMonitoring.setup(ENV)
Rails.application.config.after_initialize { ErrorMonitoring.send_test_event_on_boot(ENV) }
