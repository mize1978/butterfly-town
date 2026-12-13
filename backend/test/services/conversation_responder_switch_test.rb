require "test_helper"

# #32 会話の返事の作り手の差し替え口。CONVERSATION_RESPONDER=llm のときだけ実LLM（住民の判断の RESIDENT_RESPONDER とは別）
class ConversationResponderSwitchTest < ActiveSupport::TestCase
  def build(env) = ConversationResponder.build(env)

  test "指定が無ければ決まった返事（費用なし）。住民の判断を llm にしても、会話は別に切り替える" do
    assert_same ConversationResponder.fixed, build({})
    assert_same ConversationResponder.fixed, build("RESIDENT_RESPONDER" => "llm", "ANTHROPIC_API_KEY" => "k")
    assert_same ConversationResponder.fixed, build("CONVERSATION_RESPONDER" => "fixed")
  end

  test "llm を指定すると実LLM。API キーは環境変数から読む" do
    r = build("CONVERSATION_RESPONDER" => "llm", "ANTHROPIC_API_KEY" => "test-key")
    assert_kind_of LlmConversationResponder, r
    assert r.billable?
  end

  test "llm を指定したのに API キーが無ければ、決まった返事に黙って戻さず失敗させる。知らない指定も失敗させる" do
    assert_includes assert_raises(KeyError) { build("CONVERSATION_RESPONDER" => "llm") }.message, "ANTHROPIC_API_KEY"
    assert_raises(ArgumentError) { build("CONVERSATION_RESPONDER" => "gpt") }
  end

  test "テストでは決まった返事を使う" do
    assert_same ConversationResponder.fixed, ConversationResponder.default
  end
end
