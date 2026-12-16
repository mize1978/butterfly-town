require "test_helper"

# #32 会話の返事を実LLM で作る。API キーなしで動く偽のクライアントで、呼び出しの中身・返事の受け取り方・
# 失敗の分け方（課金されていない／結果が分からない）を確かめる。実際の API は呼ばない
class LlmConversationResponderTest < ActiveSupport::TestCase
  Usage = Struct.new(:input_tokens, :output_tokens, :cache_creation_input_tokens, :cache_read_input_tokens)
  Block = Struct.new(:type, :text)
  Message = Struct.new(:content, :stop_reason, :usage)

  class FakeClient
    attr_reader :created, :counted

    def initialize(reply: { "reply" => "準備は順調だよ。" }, stop: :end_turn, raise_on_create: nil, raise_on_count: nil)
      @reply, @stop, @raise_create, @raise_count = reply, stop, raise_on_create, raise_on_count
      @created, @counted = [], []
    end

    def messages = self

    def count_tokens(**params)
      @counted << params
      raise @raise_count if @raise_count
      Struct.new(:input_tokens).new(612)
    end

    def create(**params)
      @created << params
      raise @raise_create if @raise_create
      text = @reply.is_a?(String) ? @reply : JSON.generate(@reply)
      Message.new([ Block.new(:text, text) ], @stop, Usage.new(612, 38, 0, 0))
    end
  end

  CONTEXT = {
    "resident_key" => "c", "topic" => "others", "topic_label" => "ほかの住民のこと",
    "personality" => [ "秘密を守りたい" ], "goals" => [ "祭りを成功させる" ],
    "memories" => [ { "fact_key" => "e2", "content" => "Bは家族の用事で準備に来られなかった", "interpretation" => "Bは悪くない" } ]
  }.freeze

  def responder(**client) = LlmConversationResponder.new(client: FakeClient.new(**client))

  test "費用のかかる作り手。モデルは住民の判断と同じ" do
    r = responder
    assert r.billable?
    assert_equal "claude-haiku-5-5", r.model
    assert_equal LlmResponder.config.fetch("model"), r.model
  end

  test "呼び出しの中身：話題・性格・目標・本人の記憶だけを入れ、返事は reply の1項目の JSON で受け取る" do
    req = responder.request(CONTEXT)
    assert_equal 400, req[:max_tokens]
    prompt = req[:messages].sole.fetch(:content)
    assert_includes prompt, "ほかの住民のこと"
    assert_includes prompt, "秘密を守りたい"
    assert_includes prompt, "家族の用事"
    assert_includes req[:system_], "記憶にないことは知りません"
    assert_includes req[:system_], "秘密を守りたい"
    assert_equal({ type: :json_schema, schema: LlmConversationResponder::SCHEMA }, req[:output_config][:format])
    assert_equal %w[reply], LlmConversationResponder::SCHEMA[:required]
  end

  test "住民の名前：本人も記憶の中の相手も、A・B・C ではなく表示名（Ren・Tetsu・Yuki）で渡す（返事に A・B・C が出ないように）" do
    prompt = responder.request(CONTEXT)[:messages].sole.fetch(:content)
    assert_includes prompt, "\"あなた\": \"Yuki\""
    assert_includes prompt, "Tetsuは家族の用事で準備に来られなかった"
    assert_includes prompt, "Tetsuは悪くない"
    assert_no_match(/(?<![A-Za-z])[ABC](?![A-Za-z])/, prompt)
    assert_equal "Bは悪くない", CONTEXT.fetch("memories").sole.fetch("interpretation") # 渡された記憶（保存データ）は書き換えない
  end

  test "estimate は入力トークン数（課金されない）と出力の上限を返す" do
    r = responder
    assert_equal [ 612, 400 ], r.estimate(CONTEXT)
  end

  test "数えられなければ呼ぶ前に Unavailable" do
    r = responder(raise_on_count: Anthropic::Errors::APIConnectionError.new(url: URI("https://x"), request: nil))
    assert_raises(LlmResponder::Unavailable) { r.estimate(CONTEXT) }
  end

  test "返事と使用量を返す。前後の空白は落とす" do
    reply, usage = responder(reply: { "reply" => "  準備は順調だよ。\n" }).call_billed(CONTEXT)
    assert_equal "準備は順調だよ。", reply
    assert_equal({ "input_tokens" => 612, "output_tokens" => 38, "cache_creation_input_tokens" => 0, "cache_read_input_tokens" => 0 }, usage)
  end

  test "使えない返事は nil（断られた・出力の上限で切れた・JSON でない・空・長すぎる）。使用量は返す" do
    [
      { stop: :refusal }, { stop: :max_tokens }, { reply: "ただの文" }, { reply: { "reply" => "  " } },
      { reply: { "reply" => 3 } }, { reply: { "reply" => "あ" * 241 } }, { reply: [ "reply" ] }
    ].each do |args|
      reply, usage = responder(**args).call_billed(CONTEXT)
      assert_nil reply, args.inspect
      assert_equal 612, usage["input_tokens"]
    end
    assert_equal "あ" * 240, responder(reply: { "reply" => "あ" * 240 }).call_billed(CONTEXT).first
  end

  test "API が受け付けなかった（4xx）は課金されていないので NotBilled。5xx・通信エラーはそのまま投げる（結果が分からない）" do
    bad = Anthropic::Errors::BadRequestError.new(url: URI("https://x"), status: 400, headers: {}, body: nil, request: nil, response: nil)
    assert_raises(AiBudget::NotBilled) { responder(raise_on_create: bad).call_billed(CONTEXT) }
    down = Anthropic::Errors::InternalServerError.new(url: URI("https://x"), status: 500, headers: {}, body: nil, request: nil, response: nil)
    assert_raises(Anthropic::Errors::InternalServerError) { responder(raise_on_create: down).call_billed(CONTEXT) }
  end
end
