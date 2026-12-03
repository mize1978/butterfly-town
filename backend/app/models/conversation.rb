# 住民との会話（#32）。1回の会話＝プレイヤーの話題と住民の返事。status：pending（返事待ち）・answered・discarded（反映しなかった）
class Conversation < ApplicationRecord
  belongs_to :playthrough
  has_many :messages, class_name: "ConversationMessage", dependent: :destroy
end
