require "test_helper"
require "minitest/mock"

# Sentry の受信を確かめるための確認用イベント（config/initializers/sentry.rb の ErrorMonitoring.send_test_event）。
# - SENTRY_SEND_TEST_EVENT が "true" のときだけ送る（"1"・"TRUE" などでは送らない）
# - 送るのは固定の文だけ。リクエスト・利用者・Cookie・IP は入れない
# - 送れなくても例外を外に出さない（起動を止めない）。ログには例外の種類だけを書く
class ErrorMonitoringTestEventTest < ActiveSupport::TestCase
  DSN_ENV = { "SENTRY_DSN" => "http://public@127.0.0.1/1", "RENDER_GIT_COMMIT" => "abc1234", "SENTRY_ENVIRONMENT" => "production" }.freeze

  class RefusingTransport < Sentry::DummyTransport
    def send_event(_event) = raise(Sentry::ExternalError, "the server responded with status 403")
  end

  teardown { Sentry.close if Sentry.initialized? }

  def setup_sentry(transport = Sentry::DummyTransport)
    assert(ErrorMonitoring.setup(DSN_ENV) { |c| c.transport.transport_class = transport; c.background_worker_threads = 0 })
  end

  def log_of
    io = StringIO.new
    result = yield ActiveSupport::Logger.new(io)
    [ result, io.string ]
  end

  test "SENTRY_SEND_TEST_EVENT が \"true\" でなければ送らない" do
    setup_sentry
    [ {}, { "SENTRY_SEND_TEST_EVENT" => "" }, { "SENTRY_SEND_TEST_EVENT" => "1" }, { "SENTRY_SEND_TEST_EVENT" => "TRUE" }, { "SENTRY_SEND_TEST_EVENT" => "false" } ].each do |env|
      refute ErrorMonitoring.send_test_event(env), env.inspect
    end
    assert_empty Sentry.get_current_client.transport.events
  end

  test "SENTRY_DSN が無ければ、true でも送らずにログに残す" do
    refute Sentry.initialized?
    sent, log = log_of { |logger| ErrorMonitoring.send_test_event({ "SENTRY_SEND_TEST_EVENT" => "true" }, logger:) }
    refute sent
    assert_includes log, "SENTRY_DSN が無い"
  end

  test "true なら固定の文を1件だけ送る。リクエスト・利用者・Cookie・IP は入れず、版と環境は付ける" do
    setup_sentry
    sent, log = log_of { |logger| ErrorMonitoring.send_test_event({ "SENTRY_SEND_TEST_EVENT" => "true" }, logger:) }
    assert sent

    events = Sentry.get_current_client.transport.events
    assert_equal 1, events.size
    event = events.last.to_h
    assert_equal ErrorMonitoring::TEST_EVENT_MESSAGE, event[:message]
    assert_equal :info, event[:level].to_sym
    assert_equal [ "abc1234", "production" ], event.values_at(:release, :environment)
    assert_nil event[:request]
    assert_empty event[:user].to_h
    assert_nil event[:exception]
    assert_includes log, "確認用イベントを送信した"
    assert_includes log, event[:event_id]
  end

  test "送れなくても例外を外に出さず、ログには例外の種類だけを書く（応答の中身は書かない）" do
    setup_sentry(RefusingTransport)
    sent, log = log_of { |logger| ErrorMonitoring.send_test_event({ "SENTRY_SEND_TEST_EVENT" => "true" }, logger:) }
    refute sent
    assert_includes log, "確認用イベントを送れなかった：Sentry::ExternalError"
    refute_includes log, "403"
  end

  test "起動時は、サーバーとして起動したときだけ、別のスレッドで送る（db:prepare やコンソールでは送らない）" do
    calls = []
    ErrorMonitoring.stub(:send_test_event, ->(env, **) { calls << env["SENTRY_SEND_TEST_EVENT"]; true }) do
      assert_nil ErrorMonitoring.send_test_event_on_boot({ "SENTRY_SEND_TEST_EVENT" => "true" }, server: false)
      ErrorMonitoring.send_test_event_on_boot({ "SENTRY_SEND_TEST_EVENT" => "true" }, server: true).join
    end
    assert_equal [ "true" ], calls
  end
end
