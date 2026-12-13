module Api
  module V1
    # POST /api/v1/playthrough/conversations  { resident: "a", topic: "festival", request_id: }  住民と話す（#32）。
    # 受け付けと結果の返却だけを行い、処理は ResidentTalk に任せる。
    # 返事 201・同じ送信の再送 200（どちらも state と会話の行）。断った・反映しなかったとき 409（error と state）。入力の誤り 422。
    # 予算不足で返事を作れなかったときは 409 の error: budget と resume_at（再開できる時期）。
    # 他サイトからの送信は 403（SameOriginRequest）
    class ConversationsController < ApplicationController
      include GuestSession
      include SameOriginRequest

      before_action :reject_cross_site_request

      STATUS = { answered: :created, already_answered: :ok, conflict: :conflict, discarded: :conflict, invalid: :unprocessable_content }.freeze

      def create
        playthrough = current_playthrough
        return render(json: { error: "not_started" }, status: :not_found) unless playthrough

        result = ResidentTalk.new(playthrough).call(resident: params[:resident], topic: params[:topic], request_id: params[:request_id])
        json = { state: playthrough.reload.state }
        json[:error] = result.error if result.error
        json[:resume_at] = result.resume_at.iso8601 if result.resume_at
        if result.lines
          c = result.conversation
          json[:conversation] = { resident: c.resident_key, topic: c.topic, time_index: c.time_index, lines: result.lines }
        end
        render json: json, status: STATUS.fetch(result.status)
      end
    end
  end
end
