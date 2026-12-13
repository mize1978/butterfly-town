# 住民との会話（#32）。プレイヤーが決まった話題を選び、住民の返事を作り手（ConversationResponder。CONVERSATION_RESPONDER=llm なら実LLM）が作る。
#   1. 受け付け（短いロック）：入力・終わった街・時間帯の処理中・街の絵にいない住民・返事待ち・この時間帯にもう話した、を断る。
#      返事待ち（pending）の会話を作り、開始時点の時間帯と版を残す。同じ送信番号の再送は、前の結果を返す
#   2. 返事（ロックなし）：作り手を呼ぶ（実LLMでも、待つ間に街の行をロックしない）
#   3. 反映（ロック）：時間帯と版が開始時と同じときだけ、発言を残して answered にする。違えば discarded（その時間帯の会話は使っていない）
# 会話は話を聞くだけで、記憶・行動・進み具合・出来事は変えない（発言は出来事にしない・README）。
# 1時間帯に会話1回（DB の部分一意でも守る）。返事待ちが長く残ったもの（中断）は、次の会話のときに取り下げる
# 「部品のこと」（#64）も同じ会話枠に数える。どの部品が見つかっていないかは画面だけが知っているため、
# 返事の作り手は呼ばず（AI を使わない）、話題の行だけを残す。ヒントの文は画面の固定のヒント（game/errand.ts の partHint）
# 費用のかかる作り手（実LLM。billable? が true）は、呼ぶ前に AiBudget（purpose: conversation）で予約し、応答で精算する。
# 返事を作れなかったとき（予算不足・呼ぶ前の失敗・課金されていない失敗・結果が分からない・使えない返事）は、会話を取り下げ（discarded）、
# 会話枠は使わない。費用は AiBudget の決まりどおり数える（結果が分からないときは予約額の全額）。自動では呼び直さない
class ResidentTalk
  TOPICS = { "festival" => "祭りの準備のこと", "others" => "ほかの住民のこと", "parts" => "部品のこと" }.freeze
  LOCAL_REPLY_TOPICS = %w[parts].freeze # 返事を画面が出す話題
  ABANDON_AFTER = 60.seconds

  Result = Struct.new(:status, :conversation, :lines, :error, :resume_at, keyword_init: true) do
    def values_at(*keys) = keys.map { public_send(_1) }
  end

  def initialize(playthrough, responder: ConversationResponder.default, budget: AiBudget.default)
    @playthrough, @responder, @budget = playthrough, responder, budget
  end

  # status：:answered（返事あり）・:already_answered（同じ送信の再送）・:conflict（断った）・:discarded（反映しなかった）・:invalid
  # discarded の error：reply_failed（返事を作れなかった）・budget（今月の予算不足。resume_at つき）・stale（街が変わった）
  def call(resident:, topic:, request_id:)
    error = invalid_reason(resident, topic, request_id)
    return Result.new(status: :invalid, error: error) if error

    conversation = start(resident, topic, request_id)
    return conversation if conversation.is_a?(Result)

    @call = nil
    reply = begin
      LOCAL_REPLY_TOPICS.include?(topic) ? nil : respond(conversation)
    rescue AiBudget::Exhausted => e
      return withdraw(conversation, "budget", e, resume_at: e.resume_at)
    rescue StandardError => e
      return withdraw(conversation, "reply_failed", e)
    end
    return withdraw(conversation, "reply_failed", nil) if reply.nil? && !LOCAL_REPLY_TOPICS.include?(topic)

    apply(conversation, reply)
  end

  private

  def billable? = @responder.respond_to?(:billable?) && @responder.billable?

  # 返事を作る。費用のかかる作り手は、予約 → 呼び出し → 精算の順に AiBudget を通す。
  # 呼び出しの記録（ai_calls）は、反映するまで applied: pending（街に1つだけ）。反映・取り下げで applied・discarded にする
  def respond(conversation)
    input = context(conversation)
    return @responder.call(input) unless billable?

    input_tokens, max_output_tokens = @responder.estimate(input)
    @budget.with_call(model: @responder.model, purpose: "conversation", input_tokens:, max_output_tokens:,
                      playthrough: @playthrough, guest: @playthrough.guest,
                      base_state_version: conversation.base_state_version, base_time_index: conversation.time_index) do |call|
      @call = call
      @responder.call_billed(input)
    end
  end

  # 返事を作れなかった：会話を取り下げる（会話枠は使わない）。呼び出しの記録は反映しなかったことにする
  def withdraw(conversation, error, exception, resume_at: nil)
    Rails.logger.warn("[talk] 返事を作れなかったため取り下げ：#{exception ? exception.class : 'unusable_reply'}")
    conversation.update!(status: "discarded")
    mark_call("discarded")
    Result.new(status: :discarded, conversation: conversation, error: error, resume_at: resume_at)
  end

  def mark_call(applied)
    AiCall.where(id: @call.id, applied: "pending").update_all(applied: applied, updated_at: Time.current) if @call
  end

  def invalid_reason(resident, topic, request_id)
    return "invalid_request_id" unless request_id.is_a?(String) && request_id.match?(/\A[\w-]{1,64}\z/)
    return "invalid_resident" unless ResidentCatalog.keys.include?(resident)
    return "invalid_topic" unless TOPICS.key?(topic)

    nil
  end

  def conflict(error) = Result.new(status: :conflict, error: error)

  def start(resident_key, topic, request_id)
    @playthrough.with_lock do
      done = @playthrough.conversations.find_by(request_id: request_id)
      next replay(done) if done
      next conflict("finished") unless @playthrough.status == "in_progress"
      next conflict("running") if @playthrough.time_slot_runs.exists?(time_index: @playthrough.time_index, status: "running")

      resident = @playthrough.residents.find_by!(key: resident_key)
      next conflict("not_here") unless TownMap.current.fetch("places").key?(resident.location_key)

      abandoned = @playthrough.conversations.where(status: "pending", created_at: ...ABANDON_AFTER.ago).update_all(status: "discarded", updated_at: Time.current)
      # 中断した会話の呼び出しの記録も、反映しなかったことにする（返事待ちの会話が無いときだけ。街に1つだけの決まりを保つ）
      if abandoned.positive? && !@playthrough.conversations.exists?(status: "pending")
        AiCall.where(playthrough: @playthrough, purpose: "conversation", applied: "pending").update_all(applied: "discarded", updated_at: Time.current)
      end
      next conflict("pending") if @playthrough.conversations.exists?(status: "pending")
      next conflict("already_talked") unless @playthrough.talk_available?

      @playthrough.conversations.create!(resident_key: resident_key, topic: topic, time_index: @playthrough.time_index,
                                         base_state_version: @playthrough.state_version, status: "pending", request_id: request_id)
    end
  end

  def replay(conversation)
    case conversation.status
    when "answered" then Result.new(status: :already_answered, conversation: conversation, lines: lines(conversation))
    when "pending" then conflict("pending")
    else Result.new(status: :discarded, conversation: conversation, error: "stale")
    end
  end

  # 作り手に渡す入力：住民の人格・目標と本人の記憶、選んだ話題だけ（ほかの住民の記憶・街全体は入れない）
  def context(conversation)
    resident = @playthrough.residents.includes(:memories).find_by!(key: conversation.resident_key)
    definition = ResidentCatalog.find(resident.key)
    {
      "resident_key" => resident.key, "topic" => conversation.topic, "topic_label" => TOPICS.fetch(conversation.topic),
      "personality" => definition.fetch("personality"), "goals" => definition.fetch("goals"),
      "memories" => resident.memories.sort_by(&:id).map { { "fact_key" => _1.fact_key, "content" => _1.content, "interpretation" => _1.interpretation } }
    }
  end

  def apply(conversation, reply)
    @playthrough.with_lock do
      conversation.reload
      unless conversation.status == "pending"
        mark_call("discarded")
        next replay(conversation)
      end

      unless @playthrough.status == "in_progress" && @playthrough.time_index == conversation.time_index &&
             @playthrough.state_version == conversation.base_state_version
        conversation.update!(status: "discarded")
        mark_call("discarded")
        next Result.new(status: :discarded, conversation: conversation, error: "stale")
      end

      say(conversation, "player", conversation.resident_key, TOPICS.fetch(conversation.topic))
      say(conversation, conversation.resident_key, "player", reply, ai_call_id: @call&.id) if reply
      conversation.update!(status: "answered")
      mark_call("applied")
      Result.new(status: :answered, conversation: conversation, lines: lines(conversation))
    end
  end

  def say(conversation, speaker, listener, body, ai_call_id: nil)
    conversation.messages.create!(playthrough: @playthrough, time_index: conversation.time_index,
                                  speaker_key: speaker, listener_key: listener, body: body, ai_call_id: ai_call_id)
  end

  def lines(conversation) = conversation.messages.order(:id).map { { speaker: _1.speaker_key, text: _1.body } }
end
