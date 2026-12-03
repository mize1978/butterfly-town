require "test_helper"

# #34 終わった街の振り返り。GET /api/v1/playthrough/result は、同じ Cookie のゲストが最後に終えた街の
# 勝敗・進み具合・出来事を返す。もう一度遊ぶ（POST /api/v1/playthrough）は、初期状態の新しい街を作る
class Api::V1::ResultsControllerTest < ActionDispatch::IntegrationTest
  def body = response.parsed_body
  def start = post(api_v1_playthrough_path)
  def guest_playthrough = Playthrough.order(:id).last

  # いまの街を最後まで進めた状態にする（出来事は直接置く）
  def finish!(pt, progress:, result:)
    pt.update_columns(status: "finished", time_index: 14, festival_progress: progress, result: result, finished_at: Time.current)
  end

  def event!(pt, kind, time_index:, actor: "player", target: nil, fact_key: nil, payload: {})
    pt.world_events.create!(command_id: "t-#{kind}-#{time_index}-#{pt.world_events.count}", kind: kind, actor_key: actor,
                            target_key: target, fact_key: fact_key, time_index: time_index, payload: payload)
  end

  test "Cookie なしは 404（no_result）" do
    get api_v1_playthrough_result_path
    assert_response :not_found
    assert_equal "no_result", body["error"]
  end

  test "進行中の街しかないときは 404（no_result）" do
    start
    get api_v1_playthrough_result_path
    assert_response :not_found
    assert_equal "no_result", body["error"]
  end

  test "終わった街の勝敗・進み具合・成功ライン・介入の回数と、出来事を時間帯の順に返す" do
    start
    pt = guest_playthrough
    event!(pt, "worked", time_index: 3, actor: "a", payload: { "params" => { "task" => "setup" }, "reason" => "内部の理由" })
    event!(pt, "rumored", time_index: 0, target: "a", fact_key: "e2", payload: { "request" => { "kind" => "rumor" } })
    event!(pt, "gathering_announced", time_index: 1, payload: { "place" => "plaza", "at" => 3, "request" => { "kind" => "gathering" } })
    event!(pt, "gathering_held", time_index: 3, payload: { "place" => "plaza", "attendees" => %w[b c] })
    event!(pt, "accepted", time_index: 2, actor: "b", target: "a", payload: { "params" => { "answer" => "accept", "task" => "setup" } })
    pt.update_columns(interventions_used: 2)
    finish!(pt, progress: 8, result: "success")

    get api_v1_playthrough_result_path
    assert_response :ok
    assert_equal [ "success", 8, 7, 15, 2 ], body.values_at("result", "festival_progress", "success_progress", "time_slots", "interventions_used")
    assert_equal [ [ 0, "rumored" ], [ 1, "gathering_announced" ], [ 2, "accepted" ], [ 3, "worked" ], [ 3, "gathering_held" ] ],
                 body["events"].map { _1.values_at("time_index", "kind") }
    held = body["events"].find { _1["kind"] == "gathering_held" }
    assert_equal({ "place" => "plaza", "attendees" => %w[b c] }, held["payload"])
    assert_equal({ "place" => "plaza", "at" => 3 }, body["events"].find { _1["kind"] == "gathering_announced" }["payload"])
    worked = body["events"].find { _1["kind"] == "worked" }
    assert_equal({ "params" => { "task" => "setup" } }, worked["payload"], "住民の判断の理由や介入の送信内容は返さない")
  end

  test "勝敗が保存される前（#34 より前）に終えた街は、進み具合から勝敗を決めて返す（保存済みの勝敗があればそれを使う）" do
    start
    pt = guest_playthrough
    finish!(pt, progress: 7, result: nil)
    get api_v1_playthrough_result_path
    assert_response :ok
    assert_equal [ "success", 7 ], body.values_at("result", "festival_progress")
    pt.update_columns(festival_progress: 6)
    get api_v1_playthrough_result_path
    assert_equal "failure", body["result"]
    pt.update_columns(result: "success")
    get api_v1_playthrough_result_path
    assert_equal "success", body["result"], "保存済みの勝敗を優先する"
  end

  test "最後に終えた街を返す（前に終えた街ではなく）" do
    start
    first = guest_playthrough
    finish!(first, progress: 3, result: "failure")
    first.update_columns(finished_at: 2.hours.ago)
    start
    second = guest_playthrough
    finish!(second, progress: 9, result: "success")
    get api_v1_playthrough_result_path
    assert_equal [ "success", 9 ], body.values_at("result", "festival_progress")
  end

  test "ほかのゲストの終わった街は返さない" do
    other = start_playthrough
    finish!(other, progress: 9, result: "success")
    start
    get api_v1_playthrough_result_path
    assert_response :not_found
  end

  test "終わった後に「もう一度遊ぶ」と、前の状態を引き継がない初期状態の新しい街ができる" do
    start
    pt = guest_playthrough
    pt.update_columns(interventions_used: 3)
    pt.residents.find_by!(key: "a").update!(location_key: "shop")
    event!(pt, "rumored", time_index: 0, target: "a", fact_key: "e2")
    finish!(pt, progress: 8, result: "success")

    assert_difference -> { Playthrough.count } => 1 do
      start
    end
    assert_response :created
    assert_equal [ "in_progress", 0, 0, 3, nil ], body.values_at("status", "time_index", "festival_progress", "interventions_left", "result")
    assert_equal ResidentCatalog.keys.map { { "key" => _1, "location_key" => ResidentCatalog.initial_location(_1) } }, body["residents"]
    fresh = guest_playthrough
    refute_equal pt.id, fresh.id
    assert_empty fresh.world_events
    assert_equal ResidentCatalog.data.fetch("residents").sum { _1.fetch("memories", []).size }, Memory.joins(:resident).where(residents: { playthrough_id: fresh.id }).count,
                 "記憶は最初の記憶だけ（うわさで得た記憶を引き継がない）"
    get api_v1_playthrough_result_path
    assert_equal "success", body["result"], "前の街の結果は、新しい街を始めた後も見られる"
  end
end
