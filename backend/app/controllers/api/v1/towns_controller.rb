module Api
  module V1
    # 街の地図の定義を返す。今は街が1つだけなので、ID を受け取らずに現在の街を返す。
    # ai：画面で「住民の行動判断」と「会話の返事」がそれぞれ AI か決まった返事かを区別するため、いまの作り手を添える（#30・#32）。
    #   decisions（ResidentResponder）・conversation（ConversationResponder）は、費用のかかる作り手（実LLM）なら llm、それ以外は fixed
    class TownsController < ApplicationController
      def show
        ai = { "decisions" => kind(ResidentResponder.default), "conversation" => kind(ConversationResponder.default) }
        render json: TownMap.current.merge("ai" => ai)
      end

      private

      def kind(responder) = responder.respond_to?(:billable?) && responder.billable? ? "llm" : "fixed"
    end
  end
end
