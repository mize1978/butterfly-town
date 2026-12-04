# 住民との会話（#32）の返事の作り手。いまは決まった返事（config/conversation_replies.yml）。
# 入力は ConversationContext と同じ形の Hash（住民・話題・人格・目標・本人の記憶）で、返事の文を1つ返す。DB には触れない。
# #30 で実LLMに差し替えるときは、同じ入力から返事を作り、AiBudget（purpose: conversation）を通す
class ConversationResponder
  PATH = Rails.root.join("config/conversation_replies.yml")

  def self.default = @default ||= new(YAML.safe_load_file(PATH).fetch("rules"))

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
