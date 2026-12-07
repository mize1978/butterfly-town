require "test_helper"

# #36 N+1 を防ぐ。
# - テスト環境では strict_loading（n_plus_one_only）を有効にし、まとめて読んだレコードから関連を1件ずつ読むと例外になる
# - 街の状態（GET /api/v1/playthrough）と振り返り（GET /api/v1/playthrough/result）は、住民や出来事が増えても問い合わせの回数が増えない
class NPlusOneTest < ActionDispatch::IntegrationTest
  include TestData

  # 1回のリクエストで流れた SQL の数（スキーマ・トランザクション・キャッシュは数えない）
  def count_queries
    count = 0
    counter = lambda do |*, payload|
      count += 1 unless payload[:name].in?(%w[SCHEMA TRANSACTION CACHE]) || payload[:cached]
    end
    ActiveSupport::Notifications.subscribed(counter, "sql.active_record") { yield }
    count
  end

  def confirm(time_index) = post(api_v1_playthrough_time_slots_path, params: { time_index: time_index }, as: :json)

  test "テスト環境では、まとめて読んだ住民から記憶を1件ずつ読むと例外になる（1件だけ読んだレコードは対象外）" do
    playthrough = start_playthrough
    assert_raises(ActiveRecord::StrictLoadingViolationError) do
      Playthrough.find(playthrough.id).residents.to_a.each { _1.memories.to_a }
    end
    assert_nothing_raised { Resident.find(resident_of(playthrough, "a").id).memories.to_a }
  end

  test "街の状態：住民が1人でも3人でも、問い合わせの回数は同じ" do
    guest_one, token_one = Guest.issue!
    add_resident(empty_playthrough(guest: guest_one), "a")
    guest_three, token_three = Guest.issue!
    start_playthrough(guest_three)

    counts = [ token_one, token_three ].map do |token|
      cookies[GuestSession::COOKIE] = token
      count_queries { get api_v1_playthrough_path }.tap { assert_response :ok }
    end
    assert_equal 3, response.parsed_body["residents"].size
    assert_equal counts.first, counts.last, "住民の数で問い合わせが増えない"
  end

  test "街の状態と振り返り：時間帯を進めて出来事・記憶・会話が増えても、問い合わせの回数は同じ" do
    post api_v1_playthrough_path
    assert_response :created
    before = count_queries { get api_v1_playthrough_path }

    (0..6).each { confirm(_1).then { assert_response :ok } }
    playthrough = Playthrough.sole
    assert_operator playthrough.world_events.count, :>, 3, "出来事が増えている"
    after = count_queries { get api_v1_playthrough_path }
    assert_equal before, after, "街の状態"

    (7..14).each { confirm(_1) }
    assert_equal "finished", response.parsed_body.dig("state", "status")
    many = count_queries { get api_v1_playthrough_result_path }
    assert_response :ok
    assert_operator response.parsed_body["events"].size, :>, 3

    # 出来事が1つも無いまま終えた街（別のゲスト）と比べる
    guest, token = Guest.issue!
    empty_playthrough(guest: guest, status: "finished", finished_at: Time.current, time_index: 14, result: "failure")
    cookies[GuestSession::COOKIE] = token
    none = count_queries { get api_v1_playthrough_result_path }
    assert_response :ok
    assert_equal [], response.parsed_body["events"]
    assert_equal none, many, "振り返り：出来事の数で問い合わせが増えない"
  end
end
