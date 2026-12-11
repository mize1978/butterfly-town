module Api
  module V1
    # 街の地図の定義を返す。今は街が1つだけなので、ID を受け取らずに現在の街を返す。
    # ai：画面で「住民の行動判断はAI・会話は決まった返事」を区別するため、いまの作り手を添える（#30）。
    #   decisions は費用のかかる作り手（実LLM）なら llm。会話（#32）はまだ決まった返事だけなので、いつも fixed
    class TownsController < ApplicationController
      def show
        render json: TownMap.current.merge("ai" => { "decisions" => llm_decisions? ? "llm" : "fixed", "conversation" => "fixed" })
      end

      private

      def llm_decisions?
        r = ResidentResponder.default
        r.respond_to?(:billable?) && r.billable?
      end
    end
  end
end
