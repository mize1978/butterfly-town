require "test_helper"

# #48 遊びの流れを API で通しで確かめる。ゲストで街を始める → 途中で再読み込み → 介入（#33）→ 15 の時間帯を確定 →
# 街が終わり勝敗が決まる（#34）→ 振り返り → もう一度遊ぶ（初期状態の新しい街）までを、画面と同じ API の順に呼ぶ。
# 住民の判断は決まった応答（config/fixed_responses.yml・費用なし）。勝敗の数は決まった応答での値
class FullPlaythroughTest < ActionDispatch::IntegrationTest
  INITIAL_PLACES = ResidentCatalog.keys.map { { "key" => _1, "location_key" => ResidentCatalog.initial_location(_1) } }.freeze

  def body = response.parsed_body
  def start = post(api_v1_playthrough_path)
  def reload = get(api_v1_playthrough_path)
  def confirm(time_index) = post(api_v1_playthrough_time_slots_path, params: { time_index: time_index }, as: :json)
  def intervene(**params) = post(api_v1_playthrough_interventions_path, params: params, as: :json)
  def result = get(api_v1_playthrough_result_path)

  def assert_initial_state
    assert_equal [ "in_progress", 0, 15, 0, 3, nil, 7 ],
                 body.values_at("status", "time_index", "time_slots", "festival_progress", "interventions_left", "result", "success_progress")
    assert_equal INITIAL_PLACES, body["residents"]
  end

  # 時間帯 from〜to を順に確定する。どれも 200 で、確定した時間帯の結果が返る
  def confirm_slots(range)
    range.each do |t|
      confirm(t)
      assert_response :ok, "時間帯 #{t} の確定"
      assert_equal [ t, "confirmed" ], body["time_slot"].values_at("time_index", "status")
    end
  end

  test "成功する遊び方：うわさで祭りが進み、15 の時間帯の後に成功となり、もう一度遊ぶと初期状態に戻る" do
    # ゲストで始める
    start
    assert_response :created
    assert_initial_state
    first_id = Playthrough.sole.id

    # 介入（#33）：最初の時間帯に、住民aへ「Bは急な家族の用事で準備に参加できなかった（e2）」のうわさ
    intervene(kind: "rumor", request_id: "full-rumor-1", target: "a", fact_key: "e2")
    assert_response :created
    assert_equal [ 2, "rumored", "a" ], [ body.dig("state", "interventions_left"), *body["event"].values_at("kind", "target_key") ]

    # 途中で再読み込みしても、同じ街・同じ時間帯に戻る（GET でも、「ゲストで遊ぶ」の POST でも新しい街を作らない）
    confirm_slots(0..6)
    reload
    assert_response :ok
    assert_equal [ "in_progress", 7, 2 ], body.values_at("status", "time_index", "interventions_left")
    progress_mid = body["festival_progress"]
    assert_no_difference -> { Playthrough.count } do
      start
    end
    assert_response :ok
    assert_equal [ 7, progress_mid ], body.values_at("time_index", "festival_progress")
    assert_equal first_id, Playthrough.order(:id).last.id

    # 残りの時間帯を確定すると街が終わり、勝敗が決まる（#34）
    confirm_slots(7..14)
    assert_equal [ "finished", 14, 8, "success" ], body["state"].values_at("status", "time_index", "festival_progress", "result")

    # 終わった街：進行中の街は無く、介入も時間帯の確定もできない（最後の時間帯の二度押しは確定済みとして同じ答え）
    reload
    assert_response :not_found
    intervene(kind: "rumor", request_id: "full-rumor-2", target: "b", fact_key: "e1")
    assert_response :not_found
    confirm(14)
    assert_response :ok
    assert_equal "success", body.dig("state", "result")

    # 振り返り：勝敗・進み具合・介入と出来事
    result
    assert_response :ok
    assert_equal [ "success", 8, 7, 1 ], body.values_at("result", "festival_progress", "success_progress", "interventions_used")
    kinds = body["events"].map { _1["kind"] }
    assert_equal 8, kinds.count("worked"), "進み具合は成立した作業の数"
    assert_equal [ 0, "rumored", "a" ], body["events"].first.values_at("time_index", "kind", "target_key")
    assert_equal body["events"].map { _1["time_index"] }.sort, body["events"].map { _1["time_index"] }, "時間帯の順"

    # もう一度遊ぶ：前の状態を引き継がない、初期状態の新しい街
    assert_difference -> { Playthrough.count } => 1 do
      start
    end
    assert_response :created
    assert_initial_state
    refute_equal first_id, Playthrough.order(:id).last.id
    reload
    assert_equal 0, body["time_index"], "再読み込みすると新しい街に戻る"

    # 前の街の結果は、新しい街を始めた後も見られる
    result
    assert_equal [ "success", 8 ], body.values_at("result", "festival_progress")
  end

  test "失敗する遊び方：最初に集まりを開くと祭りが進まず失敗し、振り返りに告知と開催結果が出る" do
    start
    intervene(kind: "gathering", request_id: "full-gathering-1", place: "plaza")
    assert_response :created
    assert_equal [ "gathering_announced", { "place" => "plaza", "at" => 1 } ], [ body.dig("event", "kind"), body.dig("event", "payload").slice("place", "at") ]

    confirm_slots(0..14)
    assert_equal [ "finished", 6, "failure" ], body["state"].values_at("status", "festival_progress", "result")

    result
    assert_response :ok
    assert_equal [ "failure", 6, 1 ], body.values_at("result", "festival_progress", "interventions_used")
    held = body["events"].find { _1["kind"] == "gathering_held" }
    assert_equal [ 1, { "place" => "plaza", "attendees" => %w[a b c] } ], held.values_at("time_index", "payload")
    assert body["events"].any? { _1["kind"] == "gathering_announced" && _1["time_index"].zero? }

    start
    assert_response :created
    assert_initial_state
  end
end
