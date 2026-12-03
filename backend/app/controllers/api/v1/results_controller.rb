module Api
  module V1
    # 終わった街の振り返り（#34）。
    #   GET /api/v1/playthrough/result  同じ Cookie のゲストが最後に終えた街の勝敗・進み具合・出来事。無ければ 404（no_result）
    # 出来事は時間帯の順。住民の判断の理由（reason）や介入の送信内容（request）は返さない。
    # うわさは、相手がもう知っていたかどうかを返さない（出来事に持っていない・#33）。
    # 勝敗は保存済みの値を使う。#34 より前に終えた街（result が nil）は、進み具合から同じ決まりで決める
    class ResultsController < ApplicationController
      include GuestSession

      PAYLOAD_KEYS = %w[params place at attendees].freeze

      def show
        playthrough = current_guest && Playthrough.last_finished_for(current_guest)
        return render(json: { error: "no_result" }, status: :not_found) unless playthrough

        render json: {
          result: playthrough.result || Playthrough.result_for(playthrough.festival_progress),
          festival_progress: playthrough.festival_progress,
          success_progress: Playthrough::SUCCESS_PROGRESS,
          time_slots: Playthrough::TIME_SLOTS,
          interventions_used: playthrough.interventions_used,
          events: playthrough.world_events.order(:time_index, :id).map do |e|
            e.slice(:kind, :actor_key, :target_key, :fact_key, :time_index).merge(payload: e.payload.slice(*PAYLOAD_KEYS))
          end
        }
      end
    end
  end
end
