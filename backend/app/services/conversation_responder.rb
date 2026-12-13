# 住民との会話（#32）の返事の作り手。決まった返事（config/conversation_replies.yml）。
# 入力は ResidentTalk が作る Hash（住民・話題・人格・目標・本人の記憶）で、返事の文を1つ返す。DB には触れない。
#
# 差し替え口：環境変数 CONVERSATION_RESPONDER で選ぶ（住民の判断の RESIDENT_RESPONDER とは別に切り替えられる）。
#   fixed（指定なしも同じ）：この決まった返事（費用なし）
#   llm：実LLM（LlmConversationResponder）。API キーは ANTHROPIC_API_KEY だけに置く。無ければ黙って戻さず失敗させる
class ConversationResponder
  PATH = Rails.root.join("config/conversation_replies.yml")

  def self.fixed = @fixed ||= new(YAML.safe_load_file(PATH).fetch("rules"))
  def self.default = @default ||= build(ENV)

  def self.build(env)
    case env.fetch("CONVERSATION_RESPONDER", "fixed")
    when "fixed" then fixed
    when "llm"
      key = env["ANTHROPIC_API_KEY"].presence or raise KeyError, "CONVERSATION_RESPONDER=llm には ANTHROPIC_API_KEY が必要"
      LlmConversationResponder.new(client: LlmResponder.build_client(api_key: key, config: LlmConversationResponder.config))
    else raise ArgumentError, "CONVERSATION_RESPONDER が正しくない：#{env['CONVERSATION_RESPONDER'].inspect}"
    end
  end

  def initialize(rules) = @rules = rules

  def call(context)
    known = context.fetch("memories").map { _1.fetch("fact_key") }
    rule = @rules.find do |r|
      (r["resident"].nil? || r["resident"] == context.fetch("resident_key")) &&
        (r["topic"].nil? || r["topic"] == context.fetch("topic")) &&
        (r.fetch("requires_known", []) - known).empty? && (r.fetch("requires_unknown", []) & known).empty?
    end
    rule.fetch("reply")
  end
end
