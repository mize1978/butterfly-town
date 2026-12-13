require "test_helper"

# #32 会話の返事を実LLM で作るとき（費用のかかる作り手・billable?）。
# - 呼ぶ前に AiBudget（purpose: conversation）で予約し、応答で精算する。API を待つ間は DB のロックを持たない
# - 返事を作れなかったときは会話を取り下げ、会話枠は使わない（予算不足・呼ぶ前の失敗・課金されていない失敗・結果が分からない・使えない返事）
# - 費用は AiBudget の決まりどおり：結果が分からないときは予約額の全額、課金されていない失敗は0円
class ResidentTalkLlmTest < ActiveSupport::TestCase
  MODEL = "claude-haiku-5-5"

  class Responder
    attr_reader :seen, :calls

    def initialize(reply: "準備は順調だよ。", input_tokens: 800, estimate_error: nil, call_error: nil, &on_call)
      @reply, @input, @estimate_error, @call_error, @on_call, @seen, @calls = reply, input_tokens, estimate_error, call_error, on_call, [], 0
    end

    def billable? = true
    def model = MODEL

    def estimate(_context)
      @seen << ActiveRecord::Base.connection.open_transactions
      raise @estimate_error if @estimate_error

      [ @input, 400 ]
    end

    def call_billed(_context)
      @calls += 1
      @seen << ActiveRecord::Base.connection.open_transactions
      @on_call&.call
      raise @call_error if @call_error

      [ @reply, { "input_tokens" => 700, "output_tokens" => 40 } ]
    end
  end

  setup do
    @pt = start_playthrough
    @outside = ActiveRecord::Base.connection.open_transactions
  end

  def talk(responder, topic: "festival", request_id: "t-#{SecureRandom.hex(4)}")
    ResidentTalk.new(@pt, responder: responder).call(resident: "a", topic: topic, request_id: request_id)
  end

  def month = AiBudget.default.month!
  def talk_available? = @pt.reload.state[:talk_available]

  # 会話枠を使っていないこと：もう一度（決まった返事で）話せる
  def assert_slot_unused
    assert talk_available?
    assert_equal :answered, ResidentTalk.new(@pt, responder: ConversationResponder.fixed).call(resident: "a", topic: "festival", request_id: "again-#{SecureRandom.hex(3)}").status
  end

  test "返事を反映する：会話は answered、呼び出しは conversation・精算済み・反映済み、住民の発言に呼び出しの記録がつく" do
    responder = Responder.new
    result = talk(responder)
    assert_equal :answered, result.status
    assert_equal "準備は順調だよ。", result.lines.last[:text]
    call = AiCall.sole
    assert_equal %w[conversation succeeded applied], call.values_at(:purpose, :status, :applied)
    assert_equal [ 700, 40 ], call.values_at(:input_tokens, :output_tokens)
    assert_equal call.id, ConversationMessage.find_by!(speaker_key: "a").ai_call_id
    assert_nil ConversationMessage.find_by!(speaker_key: "player").ai_call_id
    assert_equal call.actual_cost_micro_yen, month.spent_micro_yen
    assert_equal 0, month.reserved_micro_yen
    refute talk_available?
  end

  test "API を待つ間（数える・呼ぶ）は、トランザクションの外にいる" do
    responder = Responder.new
    talk(responder)
    assert_equal [ @outside ] * 2, responder.seen
  end

  test "予算が足りなければ呼ばずに取り下げ、error: budget と再開できる時期を返す。会話枠は使わない" do
    month.update_columns(spent_micro_yen: month.limit_micro_yen)
    responder = Responder.new
    result = talk(responder)
    assert_equal [ :discarded, "budget" ], result.values_at(:status, :error)
    assert_equal AiBudget.default.resume_at, result.resume_at
    assert_equal 0, responder.calls
    assert_equal 0, AiCall.count
    assert_empty ConversationMessage.where(playthrough: @pt)
    assert_slot_unused
  end

  test "呼ぶ前に止まった（数えられない・プロンプトが長すぎる）ときは reply_failed。予約も費用も無く、会話枠は使わない" do
    [ Responder.new(estimate_error: LlmResponder::Unavailable.new("x")), Responder.new(input_tokens: 100_001) ].each do |responder|
      result = talk(responder)
      assert_equal [ :discarded, "reply_failed" ], result.values_at(:status, :error)
      assert_equal 0, responder.calls
    end
    assert_equal 0, AiCall.count
    assert_slot_unused
  end

  test "API が受け付けなかった（課金されていない）ときは0円で取り下げ、会話枠は使わない" do
    result = talk(Responder.new(call_error: AiBudget::NotBilled.new("400")))
    assert_equal [ :discarded, "reply_failed" ], result.values_at(:status, :error)
    assert_equal %w[failed discarded], AiCall.sole.values_at(:status, :applied)
    assert_equal 0, month.spent_micro_yen
    assert_slot_unused
  end

  test "結果が分からない（タイムアウトなど）ときは予約額の全額で数えて取り下げる。自動では呼び直さず、会話枠は使わない" do
    responder = Responder.new(call_error: Anthropic::Errors::APITimeoutError.new(url: URI("https://x"), request: nil))
    result = talk(responder)
    assert_equal [ :discarded, "reply_failed" ], result.values_at(:status, :error)
    assert_equal 1, responder.calls
    call = AiCall.sole
    assert_equal %w[unknown discarded], call.values_at(:status, :applied)
    assert_equal call.reserved_cost_micro_yen, month.spent_micro_yen
    assert_slot_unused
  end

  test "使えない返事（断られた・形が違う・長すぎる＝nil）は反映しない。費用は精算どおり数え、会話枠は使わない" do
    result = talk(Responder.new(reply: nil))
    assert_equal [ :discarded, "reply_failed" ], result.values_at(:status, :error)
    assert_equal %w[succeeded discarded], AiCall.sole.values_at(:status, :applied)
    assert_empty ConversationMessage.where(playthrough: @pt)
    assert_slot_unused
  end

  test "返事を作っている間に街が変わったら、返事を反映せず、呼び出しの記録も反映しなかったことにする" do
    responder = Responder.new { Intervention.new(Playthrough.find(@pt.id)).call(kind: "gathering", request_id: "g-race", place: "plaza") }
    result = talk(responder)
    assert_equal [ :discarded, "stale" ], result.values_at(:status, :error)
    assert_equal %w[succeeded discarded], AiCall.sole.values_at(:status, :applied)
    assert_slot_unused
  end

  test "「部品のこと」は実LLM でも作り手を呼ばない（費用なし）" do
    responder = Responder.new
    assert_equal :answered, talk(responder, topic: "parts").status
    assert_equal 0, responder.calls
    assert_equal 0, AiCall.count
  end

  test "同じ送信の再送は、もう一度呼ばずに同じ返事を返す" do
    responder = Responder.new
    first = talk(responder, request_id: "same-llm")
    again = talk(responder, request_id: "same-llm")
    assert_equal :already_answered, again.status
    assert_equal first.lines, again.lines
    assert_equal 1, responder.calls
    assert_equal 1, AiCall.count
  end

  test "中断して長く残った会話を取り下げるときは、その呼び出しの記録も反映しなかったことにし、次の会話で呼べる" do
    stuck = @pt.conversations.create!(resident_key: "a", topic: "festival", time_index: 0, base_state_version: 0, status: "pending", request_id: "stuck")
    stuck.update_columns(created_at: 2.minutes.ago)
    old = AiBudget.default.reserve!(purpose: "conversation", model: MODEL, input_tokens: 800, max_output_tokens: 400, playthrough: @pt, guest: @pt.guest)
    assert_equal "pending", old.applied

    assert_equal :answered, talk(Responder.new).status
    assert_equal "discarded", old.reload.applied
    assert_equal "discarded", stuck.reload.status
    assert_equal 1, AiCall.where(purpose: "conversation", applied: "applied").count
  end
end
