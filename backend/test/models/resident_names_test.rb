require "test_helper"

# AI 住民の表示名（a＝Ren・b＝Tetsu・c＝Yuki）。DB・判断・記憶の key は a・b・c のまま。
# プレイヤーに見える文（決まった返事・実LLM の会話の返事）では、A・B・C ではなく名前で呼ぶ
class ResidentNamesTest < ActiveSupport::TestCase
  STANDALONE_LETTER = /(?<![A-Za-z])[ABC](?![A-Za-z])/

  test "表示名は config/residents.yml の name（display_name。Class#name とは別）。key は a・b・c のまま" do
    assert_equal %w[a b c], ResidentCatalog.keys
    assert_equal({ "a" => "Ren", "b" => "Tetsu", "c" => "Yuki" }, ResidentCatalog.keys.to_h { [ _1, ResidentCatalog.display_name(_1) ] })
  end

  test "with_names：文の中の A・B・C（記憶や目標の書き方）を名前に直す。英単語や e2 などの key は変えない" do
    assert_equal "Tetsuは昨年の準備に参加しなかった", ResidentCatalog.with_names("Bは昨年の準備に参加しなかった")
    assert_equal "RenとTetsuの協力を助ける", ResidentCatalog.with_names("AとBの協力を助ける")
    assert_equal "e2 の事情を Ren に説明する", ResidentCatalog.with_names("e2 の事情を A に説明する")
    assert_equal "AI と Claude", ResidentCatalog.with_names("AI と Claude")
    assert_nil ResidentCatalog.with_names(nil)
  end

  test "決まった返事（プレイヤーに見える）は A・B・C ではなく名前で呼ぶ" do
    replies = YAML.safe_load_file(Rails.root.join("config/conversation_replies.yml")).fetch("rules").map { _1.fetch("reply") }
    assert_empty replies.grep(STANDALONE_LETTER)
    assert replies.any? { _1.include?("Tetsu") } && replies.any? { _1.include?("Ren") }
  end
end
