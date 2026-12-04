require "test_helper"

# #32 住民との会話（話題を選ぶ形）。プレイヤーは決まった話題を選び、住民の返事だけを作り手（いまは決まった返事・
# config/conversation_replies.yml。#30 で実LLMに差し替える）が作る。会話は話を聞くだけで、記憶・行動・出来事は変えない。
# 1時間帯に会話1回まで。返事を待つ会話は街に1つだけ。始めたときと同じ時間帯・同じ版のときだけ返事を反映する
class ResidentTalkTest < ActiveSupport::TestCase
  setup { @pt = start_playthrough }

  def talk(resident: "a", topic: "others", request_id: "t-#{SecureRandom.hex(4)}", responder: ConversationResponder.default)
    ResidentTalk.new(@pt, responder: responder).call(resident: resident, topic: topic, request_id: request_id)
  end

  def reply_of(result) = result.lines.last.fetch(:text)
  def confirm_slot = TimeSlotProcessor.new(@pt, responder: FixedResponder.default).call(time_index: @pt.reload.time_index)

  # --- 返事 ---

  test "話題は「祭りの準備のこと」「ほかの住民のこと」と、修理の依頼中の「部品のこと」" do
    assert_equal %w[festival others parts], ResidentTalk::TOPICS.keys
  end

  test "返事は住民の記憶で変わる：住民aは e1 だけ知っていると B を誤解し、うわさで e2 を知ると見方が変わる" do
    before = reply_of(talk(resident: "a", topic: "others"))
    assert_includes before, "約束を軽く"
    confirm_slot
    Intervention.new(@pt.reload).call(kind: "rumor", request_id: "r1", target: "a", fact_key: "e2")
    after = reply_of(talk(resident: "a", topic: "others"))
    assert_includes after, "家族の用事"
    refute_equal before, after
  end

  test "秘密を守りたい住民cは、知っている事情の中身を話さない" do
    @pt.residents.find_by!(key: "c").update!(location_key: "shop")
    text = reply_of(talk(resident: "c", topic: "others"))
    refute_match(/家族|用事/, text)
  end

  test "会話の行は、プレイヤーの話題と住民の返事の2つ。会話の記録として残し、出来事・記憶・進み具合は変えない" do
    before = { events: @pt.world_events.count, memories: Memory.count, progress: @pt.festival_progress, version: @pt.state_version }
    result = talk(resident: "a", topic: "festival")
    assert_equal :answered, result.status
    assert_equal [ "player", "a" ], result.lines.map { _1[:speaker] }
    assert_equal "祭りの準備のこと", result.lines.first[:text]
    assert_equal [ %w[player a], %w[a player] ], ConversationMessage.where(playthrough: @pt).order(:id).pluck(:speaker_key, :listener_key)
    @pt.reload
    assert_equal before, { events: @pt.world_events.count, memories: Memory.count, progress: @pt.festival_progress, version: @pt.state_version }
  end

  # --- 時間 ---

  test "会話だけでは時間帯は進まない" do
    assert_equal :answered, talk(resident: "a", topic: "festival").status
    @pt.reload
    assert_equal 0, @pt.time_index
    assert_equal "in_progress", @pt.status
    assert_empty @pt.time_slot_runs
  end

  class FailingResponder
    def call(_context) = raise Errno::ECONNRESET
  end

  test "返事の生成に失敗して会話を取り下げたときは、会話枠を消費しない" do
    result = talk(resident: "a", topic: "festival", responder: FailingResponder.new)
    assert_equal [ :discarded, "reply_failed" ], result.values_at(:status, :error)
    assert_equal "discarded", result.conversation.reload.status
    assert_empty ConversationMessage.where(playthrough: @pt)
    assert @pt.reload.state[:talk_available]
    assert_equal :answered, talk(resident: "a", topic: "festival").status
  end

  test "1時間帯に会話は1回まで。時間帯を進めると、また話せる" do
    assert @pt.state[:talk_available]
    assert_equal :answered, talk(resident: "a").status
    refute @pt.reload.state[:talk_available]
    assert_equal [ :conflict, "already_talked" ], talk(resident: "c", topic: "festival").values_at(:status, :error)
    confirm_slot
    assert @pt.reload.state[:talk_available]
    assert_equal :answered, talk(resident: "a", topic: "festival").status
  end

  test "同じ送信の再送は、同じ返事を返して二重に数えない" do
    first = talk(request_id: "same-1")
    assert_no_difference -> { Conversation.count + ConversationMessage.count } do
      again = talk(request_id: "same-1")
      assert_equal :already_answered, again.status
      assert_equal first.lines, again.lines
    end
  end

  # --- 部品のこと（#64 のヒントも、同じ会話枠に数える） ---

  class RaisingResponder
    def call(_context) = raise "部品のことでは返事の作り手を呼ばない"
  end

  test "「部品のこと」も会話枠を使う。返事の作り手は呼ばず、話題の行だけ残す（ヒントの文は画面の固定のヒント）" do
    before = { events: @pt.world_events.count, memories: Memory.count, progress: @pt.festival_progress, version: @pt.state_version }
    result = talk(resident: "a", topic: "parts", responder: RaisingResponder.new)
    assert_equal :answered, result.status
    assert_equal [ { speaker: "player", text: "部品のこと" } ], result.lines
    @pt.reload
    refute @pt.state[:talk_available]
    assert_equal before, { events: @pt.world_events.count, memories: Memory.count, progress: @pt.festival_progress, version: @pt.state_version }
  end

  test "部品 → 祭り：同じ時間帯の2回目は通らない" do
    assert_equal :answered, talk(resident: "a", topic: "parts").status
    assert_equal [ :conflict, "already_talked" ], talk(resident: "a", topic: "festival").values_at(:status, :error)
    assert_equal 1, @pt.conversations.where(status: "answered").count
  end

  test "祭り → 部品：同じ時間帯の2回目は通らない" do
    assert_equal :answered, talk(resident: "a", topic: "festival").status
    assert_equal [ :conflict, "already_talked" ], talk(resident: "a", topic: "parts").values_at(:status, :error)
    assert_equal 1, @pt.conversations.where(status: "answered").count
  end

  # --- 断る ---

  test "街の絵にいない住民（家にいる住民b）とは話せない" do
    assert_equal [ :conflict, "not_here" ], talk(resident: "b").values_at(:status, :error)
  end

  test "入力の誤り（知らない住民・話題・送信番号）は invalid" do
    assert_equal "invalid_resident", talk(resident: "z").error
    assert_equal "invalid_topic", talk(topic: "secret").error
    assert_equal "invalid_request_id", talk(request_id: "bad id!").error
  end

  test "終わった街・時間帯を処理中の街では話せない（会話の回数も使わない）" do
    time_slot_run(@pt, time_index: 0, status: "running")
    assert_equal [ :conflict, "running" ], talk.values_at(:status, :error)
    @pt.update_columns(status: "finished")
    assert_equal [ :conflict, "finished" ], talk.values_at(:status, :error)
    assert_equal 0, Conversation.where(status: "answered").count
  end

  test "返事を待つ会話があるうちは、次の会話を始めない。待ちが長く残ったもの（中断）は取り下げて始められる" do
    pending = @pt.conversations.create!(resident_key: "a", topic: "festival", time_index: 0, base_state_version: 0, status: "pending", request_id: "p-1")
    assert_equal [ :conflict, "pending" ], talk.values_at(:status, :error)
    pending.update_columns(created_at: 2.minutes.ago)
    assert_equal :answered, talk.status
    assert_equal "discarded", pending.reload.status
  end

  # --- 古い状態の返事 ---

  class SlowResponder
    def initialize(&during) = @during = during
    def call(context)
      @during.call
      ConversationResponder.default.call(context)
    end
  end

  test "返事を作っている間に街が変わったら（介入で版が進んだ）、返事を反映せず、その時間帯の会話も使わない" do
    racer = SlowResponder.new { Intervention.new(Playthrough.find(@pt.id)).call(kind: "gathering", request_id: "g-race", place: "plaza") }
    result = talk(responder: racer)
    assert_equal [ :discarded, "stale" ], result.values_at(:status, :error)
    assert_empty ConversationMessage.where(playthrough: @pt)
    assert @pt.reload.state[:talk_available]
    assert_equal :answered, talk.status
  end
end
