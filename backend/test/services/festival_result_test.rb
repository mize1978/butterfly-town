require "test_helper"

# #34 祭りの勝敗。最後の時間帯（14）を確定したときに、成立した出来事（作業）で数えた進み具合で決める。
# 成功ライン（Playthrough::SUCCESS_PROGRESS）は 7：決まった応答では、介入なし＝6・うまい介入＝8
class FestivalResultTest < ActiveSupport::TestCase
  class StubResponder
    def initialize(proposals = {}) = @proposals = proposals
    def call(context)
      me = context.fetch("resident_key")
      { "actor" => me }.merge(@proposals.fetch(me) { { "action_type" => "continue_routine", "target" => nil, "params" => {}, "reason" => "x" } })
    end
  end

  WORK = { "action_type" => "work", "target" => nil, "params" => { "task" => "setup" }, "reason" => "x" }.freeze

  setup { @pt = start_playthrough }

  # 最後の時間帯（夜）は3人とも家にいて、ふだんは誰も判断しない。rumor_to の住民にうわさを流して、判断の機会を作る
  def finish(progress:, responder: StubResponder.new, rumor_to: [])
    @pt.update_columns(time_index: 14, festival_progress: progress)
    rumor_to.each { Intervention.new(@pt).call(kind: "rumor", request_id: "r14-#{_1}", target: _1, fact_key: "e2") }
    TimeSlotProcessor.new(@pt, responder: responder).call(time_index: 14)
    @pt.reload
  end

  test "成功ラインは 7" do
    assert_equal 7, Playthrough::SUCCESS_PROGRESS
  end

  test "最後の時間帯を確定したとき、進み具合が 7 なら成功" do
    assert_equal [ "finished", "success" ], finish(progress: 7).values_at(:status, :result)
  end

  test "最後の時間帯を確定したとき、進み具合が 6 なら失敗" do
    assert_equal [ "finished", "failure" ], finish(progress: 6).values_at(:status, :result)
  end

  test "最後の時間帯に成立した作業も数える（6 から作業1つで 7 になり成功）" do
    pt = finish(progress: 6, responder: StubResponder.new("a" => WORK), rumor_to: %w[a])
    assert_equal 1, pt.world_events.where(kind: "worked", time_index: 14).count
    assert_equal [ 7, "success" ], [ pt.festival_progress, pt.result ]
  end

  test "成り立たなかった行動は数えない（その場にいない相手への誘いは出来事にならず、6 のまま失敗）" do
    invite = { "action_type" => "invite", "target" => "c", "params" => { "task" => "setup" }, "reason" => "x" }
    pt = finish(progress: 6, responder: StubResponder.new("a" => invite), rumor_to: %w[a])
    assert_empty pt.world_events.where(kind: "invited")
    assert_equal [ 6, "failure" ], [ pt.festival_progress, pt.result ]
  end

  test "最後より前の時間帯では勝敗を決めない" do
    @pt.update_columns(time_index: 13, festival_progress: 9)
    TimeSlotProcessor.new(@pt, responder: StubResponder.new).call(time_index: 13)
    @pt.reload
    assert_equal [ "in_progress", nil ], [ @pt.status, @pt.result ]
  end

  test "状態には勝敗（終わるまでは nil）と成功ラインを含める" do
    assert_equal [ nil, 7 ], @pt.state.values_at(:result, :success_progress)
    assert_equal "success", finish(progress: 8).state[:result]
  end
end
