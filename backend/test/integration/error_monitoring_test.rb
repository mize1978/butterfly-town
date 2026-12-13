require "test_helper"
require "minitest/mock"

# 本番のエラー監視（Sentry・config/initializers/sentry.rb）。SENTRY_DSN が無ければ何も送らない。
# DSN があるときは、処理できなかったエラーを送り、利用者の情報・Cookie は送らない（送り先は偽物の DummyTransport）
class ErrorMonitoringTest < ActionDispatch::IntegrationTest
  teardown { Sentry.close if Sentry.initialized? }

  test "SENTRY_DSN が無ければ動かさない（手元・テスト・CI からは送らない）" do
    refute Sentry.initialized?
    refute ErrorMonitoring.setup({})
    refute ErrorMonitoring.setup({ "SENTRY_DSN" => "" })
    refute Sentry.initialized?
  end

  test "DSN があれば、処理できなかったエラーを送る。Cookie・利用者の情報・IP は送らず、版はコミットの SHA" do
    env = { "SENTRY_DSN" => "http://public@127.0.0.1/1", "RENDER_GIT_COMMIT" => "abc1234", "SENTRY_ENVIRONMENT" => "production" }
    assert(ErrorMonitoring.setup(env) { |c| c.transport.transport_class = Sentry::DummyTransport; c.background_worker_threads = 0 })
    post "/api/v1/playthrough" # ゲストの Cookie を持った状態にする
    assert cookies["guest_token"].present?

    TownMap.stub(:current, -> { raise "地図を読めない（テスト）" }) do
      assert_raises(RuntimeError) { get "/api/v1/town", headers: { "X-Forwarded-For" => "203.0.113.9" } }
    end

    event = Sentry.get_current_client.transport.events.last.to_h
    assert_includes event.dig(:exception, :values, 0, :value), "地図を読めない（テスト）"
    assert_equal [ "abc1234", "production" ], event.values_at(:release, :environment)
    request = event.fetch(:request)
    assert_empty request[:cookies].to_h
    headers = request.fetch(:headers, {})
    # Cookie・転送元の IP のヘッダーは、値を伏せて送る（[Filtered]）
    assert_equal({ "Cookie" => "[Filtered]", "X-Forwarded-For" => "[Filtered]" }, headers.slice("Cookie", "X-Forwarded-For"))
    # リクエストの記録（と利用者）に、ゲストの Cookie の値・IP を入れない（スタックの前後の行には、このテストの文が入るので除く）
    refute_includes request.to_json, cookies["guest_token"]
    refute_includes request.to_json, "203.0.113.9"
    assert_nil event.dig(:user, :ip_address)
  end
end
