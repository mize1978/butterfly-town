# 1回のプレイ（街）。持ち主はユーザーかゲストのどちらか一方（DB の CHECK 制約で守る）。
# users は #16 で作るので、いまは user_id の列だけ
class Playthrough < ApplicationRecord
  MISSION = "festival" # MVP のミッションは1本
  TIME_SLOTS = 15      # 時間帯 0〜14
  INTERVENTIONS = 3
  # 祭りの成功ライン（#34）：最後の時間帯を確定したときの進み具合（成立した作業の数）がこれ以上なら成功。
  # 決まった応答では、介入なし＝6・うまい介入（最初の時間帯に住民aへ e2 のうわさ）＝8・まずい組み合わせ＝4
  SUCCESS_PROGRESS = 7

  belongs_to :guest, optional: true
  has_many :residents, dependent: :destroy
  has_many :world_events, dependent: :destroy
  has_many :relationships, dependent: :destroy
  has_many :conversation_messages, dependent: :destroy
  has_many :conversations, dependent: :destroy
  has_many :time_slot_runs, dependent: :destroy

  scope :in_progress, -> { where(status: "in_progress") }
  scope :finished, -> { where(status: "finished") }

  # 街は1件だけ直接読む（#36）。guest.playthroughs（has_many）を通して読むと、strict_loading（n_plus_one_only）では
  # 1件でも「まとめて読んだもの」と扱われ、その街から住民を読むだけで違反になるため。住民などの関連は1回の問い合わせでまとめて読む。
  # guest.id で絞る：guest が nil のとき guest_id IS NULL（ユーザーの街）を拾わず、以前と同じく失敗させる
  def self.current_for(guest) = in_progress.find_by(guest_id: guest.id, mission_key: MISSION)

  # 最後に終えた街（#34 の振り返り）。もう一度遊んで新しい街を始めた後も見られる
  def self.last_finished_for(guest) = finished.where(guest_id: guest.id, mission_key: MISSION).order(finished_at: :desc, id: :desc).first

  # 勝敗（#34）。成立した作業で数えた進み具合が成功ライン以上なら成功
  def self.result_for(progress) = progress >= SUCCESS_PROGRESS ? "success" : "failure"

  # ゲストの進行中の街を返す。無ければ初期状態（住民3人・最初の場所・最初の記憶）で作る。作ったときは2つ目の値が true
  def self.start_for!(guest)
    current = current_for(guest)
    return [ current, false ] if current

    created = transaction do
      create!(guest: guest, mission_key: MISSION).tap do |pt|
        ResidentCatalog.all.each do |definition|
          key = definition.fetch("key")
          resident = pt.residents.create!(key: key, location_key: ResidentCatalog.initial_location(key))
          definition.fetch("memories", []).each do |m|
            resident.memories.create!(fact_key: m.fetch("fact_key"), content: ResidentCatalog.fact(m.fetch("fact_key")),
                                      interpretation: m["interpretation"], source: "initial")
          end
        end
      end
    end
    [ created, true ]
  rescue ActiveRecord::RecordNotUnique
    # 同じゲストの「開始」が同時に届き、先に作られていた
    [ current_for(guest) || raise, false ]
  end

  def talk_available? = status == "in_progress" && !conversations.where(time_index: time_index, status: %w[pending answered]).exists?

  def state
    {
      status: status,
      time_index: time_index,
      time_slots: TIME_SLOTS,
      festival_progress: festival_progress,
      success_progress: SUCCESS_PROGRESS,
      result: result, # 終わるまでは nil（#34）
      interventions_left: INTERVENTIONS - interventions_used,
      talk_available: talk_available?, # この時間帯に、まだ住民と話せるか（1時間帯に会話1回・#32）
      residents: residents.sort_by { ResidentCatalog.keys.index(_1.key) }.map { { key: _1.key, location_key: _1.location_key } }
    }
  end
end
