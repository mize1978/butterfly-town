# 住民の判断の作り手（#30）を起動時に決める。RESIDENT_RESPONDER=llm なのに API キーが無いときは、ここで起動を失敗させる
# 会話の返事の作り手（#32・CONVERSATION_RESPONDER）も同じく起動時に決める
Rails.application.config.after_initialize do
  ResidentResponder.default
  ConversationResponder.default
end
