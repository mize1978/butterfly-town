require "test_helper"
require "minitest/mock"

# #32 POST /api/v1/playthrough/conversations。コントローラは受け付けと結果の返却だけ（処理は ResidentTalk）
class Api::V1::ConversationsControllerTest < ActionDispatch::IntegrationTest
  def talk(**params) = post(api_v1_playthrough_conversations_path, params: params, as: :json)
  def body = response.parsed_body

  test "ゲストの街がなければ 404" do
    talk(resident: "a", topic: "festival", request_id: "x")
    assert_response :not_found
  end

  test "返事は 201 で、会話の行と、その時間帯にはもう話せない状態を返す。同じ送信の再送は 200 で同じ行" do
    post api_v1_playthrough_path
    assert body["talk_available"]
    talk(resident: "a", topic: "others", request_id: "c-1")
    assert_response :created
    assert_equal [ "a", "others", 0 ], body["conversation"].values_at("resident", "topic", "time_index")
    assert_equal %w[player a], body.dig("conversation", "lines").map { _1["speaker"] }
    assert_equal false, body.dig("state", "talk_available")
    first = body["conversation"]
    talk(resident: "a", topic: "others", request_id: "c-1")
    assert_response :ok
    assert_equal first, body["conversation"]
  end

  test "「部品のこと」も 201 で同じ会話枠を使い、そのあと同じ時間帯の祭りの話は 409" do
    post api_v1_playthrough_path
    talk(resident: "a", topic: "parts", request_id: "p-1")
    assert_response :created
    assert_equal [ { "speaker" => "player", "text" => "部品のこと" } ], body.dig("conversation", "lines")
    assert_equal false, body.dig("state", "talk_available")
    talk(resident: "a", topic: "festival", request_id: "p-2")
    assert_response :conflict
    assert_equal "already_talked", body["error"]
  end

  test "断ったら 409（理由と状態）、入力の誤りは 422" do
    post api_v1_playthrough_path
    talk(resident: "b", topic: "festival", request_id: "c-2")
    assert_response :conflict
    assert_equal "not_here", body["error"]
    assert body.dig("state", "talk_available")
    talk(resident: "a", topic: "nope", request_id: "c-3")
    assert_response :unprocessable_content
    assert_equal "invalid_topic", body["error"]
  end

  test "他サイトからの送信（JSON でない）は 403 で、会話を作らない" do
    post api_v1_playthrough_path
    assert_no_difference -> { Conversation.count } do
      post api_v1_playthrough_conversations_path, params: { resident: "a", topic: "festival", request_id: "x-1" }
    end
    assert_response :forbidden
  end
  # 実LLM（費用のかかる作り手）で予算が足りないときは、呼ばずに 409 の budget と再開できる時期。会話枠は使わない
  class BillableResponder
    def billable? = true
    def model = "claude-haiku-5-5"
    def estimate(_context) = [ 800, 400 ]
    def call_billed(_context) = raise("予算が足りないときは呼ばない")
  end

  test "予算が足りず返事を作れなかったときは 409（error: budget・resume_at）で、その時間帯の会話はまだ使える" do
    post api_v1_playthrough_path
    month = AiBudget.default.month!
    month.update_columns(spent_micro_yen: month.limit_micro_yen)
    ConversationResponder.stub(:default, BillableResponder.new) { talk(resident: "a", topic: "festival", request_id: "b-1") }
    assert_response :conflict
    assert_equal "budget", body["error"]
    assert_equal AiBudget.default.resume_at.iso8601, body["resume_at"]
    assert_equal true, body.dig("state", "talk_available")
  end
end
