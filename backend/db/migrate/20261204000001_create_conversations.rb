# 住民との会話（#32）。プレイヤーが話題を選び、住民の返事を作り手（決まった返事・#30 で実LLM）が作る。
#   返事を待つ会話（pending）は街に1つだけ。1つの時間帯に、待ちか返事済み（answered）の会話は1つだけ（1時間帯に会話1回）。
#   返事を反映できなかった会話は discarded（何個あってもよい・その時間帯の会話は使っていない扱い）。
#   発言は conversation_messages に残し、どの会話の発言かを conversation_id で持つ
class CreateConversations < ActiveRecord::Migration[8.1]
  def change
    create_table :conversations do |t|
      t.references :playthrough, null: false, foreign_key: true
      t.string :resident_key, null: false
      t.string :topic, null: false
      t.integer :time_index, null: false
      t.integer :base_state_version, null: false
      t.string :status, null: false, default: "pending"
      t.string :request_id, null: false
      t.timestamps
    end
    add_index :conversations, :playthrough_id, unique: true, where: "status = 'pending'", name: "index_conversations_one_pending_per_playthrough"
    add_index :conversations, %i[playthrough_id time_index], unique: true, where: "status IN ('pending', 'answered')",
                                                             name: "index_conversations_one_per_time_slot"
    add_index :conversations, %i[playthrough_id request_id], unique: true
    add_check_constraint :conversations, "status IN ('pending', 'answered', 'discarded')", name: "conversations_status"
    add_check_constraint :conversations, "time_index >= 0 AND time_index <= 14", name: "conversations_time_index"

    add_reference :conversation_messages, :conversation, foreign_key: true
  end
end
