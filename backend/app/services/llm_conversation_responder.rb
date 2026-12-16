# 住民との会話（#32）の返事を実LLM で作る。決まった返事（ConversationResponder）と同じ入力（住民・話題・人格・目標・本人の記憶）から、
# 返事の文を1つ作る。DB には触れず、費用は ResidentTalk が AiBudget（purpose: conversation）で予約・精算する。
#
#   estimate：入力トークン数を数える（count_tokens。課金されない）。数えられなければ LlmResponder::Unavailable（呼ぶ前）
#   call_billed：呼んで [返事, 使用量] を返す。断られた・切れた・形が違う・長すぎる返事は nil（反映しない）
#     API が受け付けなかった（4xx）は課金されていないので AiBudget::NotBilled。
#     タイムアウト・通信エラー・5xx は課金されたか分からないので、そのまま投げる（予約額の全額で数える）
#
# 自動の呼び直しはしない（SDK の max_retries は0）
class LlmConversationResponder
  CONFIG_PATH = Rails.root.join("config/conversation_llm.yml")

  def self.config = @config ||= YAML.safe_load_file(CONFIG_PATH).freeze

  def initialize(client:, config: self.class.config)
    @client, @config = client, config
  end

  def billable? = true
  def model = @config.fetch("model")

  def estimate(context)
    input = @client.messages.count_tokens(**request(context).except(:max_tokens),
                                          request_options: { timeout: Float(@config.fetch("count_tokens_timeout_seconds")) }).input_tokens
    [ input, max_output_tokens ]
  rescue Anthropic::Errors::Error => e
    raise LlmResponder::Unavailable, "入力トークン数を数えられなかった：#{e.class.name.demodulize}"
  end

  def call_billed(context)
    message = @client.messages.create(**request(context))
    [ reply(message), usage(message.usage) ]
  rescue Anthropic::Errors::APIStatusError => e
    raise unless e.status.to_i.between?(400, 499)

    raise AiBudget::NotBilled, "API が受け付けなかった（#{e.status}）"
  end

  # 呼び出しの中身（API キーなしで確かめられるよう公開する）
  def request(context)
    {
      model: model, max_tokens: max_output_tokens, system_: system_prompt,
      messages: [ { role: "user", content: user_prompt(context) } ],
      output_config: { format: { type: :json_schema, schema: SCHEMA } }
    }
  end

  SCHEMA = { type: "object", additionalProperties: false, required: %w[reply], properties: { reply: { type: "string" } } }.freeze

  private

  def max_output_tokens = Integer(@config.fetch("max_output_tokens"))

  def reply(message)
    return nil if %i[refusal max_tokens].include?(message.stop_reason&.to_sym)

    parsed = JSON.parse(message.content.select { _1.type.to_s == "text" }.map(&:text).join)
    text = parsed.is_a?(Hash) ? parsed["reply"] : nil
    return nil unless text.is_a?(String)

    text = text.strip
    text.empty? || text.length > Integer(@config.fetch("reply_hard_limit_chars")) ? nil : text
  rescue JSON::ParserError
    nil
  end

  def usage(u)
    { "input_tokens" => u.input_tokens.to_i, "output_tokens" => u.output_tokens.to_i,
      "cache_creation_input_tokens" => u.cache_creation_input_tokens.to_i,
      "cache_read_input_tokens" => u.cache_read_input_tokens.to_i }
  end

  def system_prompt
    <<~PROMPT
      あなたは小さな街に住む住民の1人です。街を訪れた人（プレイヤー）に話題を振られたので、返事をしてください。
      - 話してよいのは、渡された「あなた自身の情報」と「あなたの記憶」にあることだけです。記憶にないことは知りません。知らないことは、知らないと答えてください。
      - 性格に合った話し方にしてください。性格に「秘密を守りたい」があるときは、人の事情の中身は話さず、ぼかしてください。
      - 会話は話を聞くだけです。約束・依頼・行動の予定は作らないでください。
      - 返事は日本語の話し言葉で、1〜3文、#{@config.fetch('reply_max_chars')}字以内にしてください。名前や話者の記号は付けないでください。
    PROMPT
  end

  def user_prompt(context)
    # 住民は表示名で渡す（記憶・目標の A・B・C も名前に直す）。返事はプレイヤーに見えるので、A・B・C が出ないようにする。
    # 渡された記憶（保存データ）は書き換えず、ここで作る文だけを直す
    named = ->(text) { ResidentCatalog.with_names(text) }
    me = {
      "あなた" => ResidentCatalog.display_name(context.fetch("resident_key")), "性格" => context.fetch("personality"),
      "目標" => context.fetch("goals").map(&named),
      "あなたの記憶" => context.fetch("memories").map { |m| m.merge("content" => named.(m["content"]), "interpretation" => named.(m["interpretation"])) }
    }
    "## あなた自身の情報\n#{JSON.pretty_generate(me)}\n\n## プレイヤーが振った話題\n#{context.fetch('topic_label')}"
  end
end
