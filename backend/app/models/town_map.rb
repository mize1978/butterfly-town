# 街の地図の定義（config/towns/*.json）。DBには保存しない固定のデータ。
# 保存が必要なもの（進行・衣装・セーブなど）は ER 図で設計してから扱う。
#
# 項目：
# - size        街の論理座標の大きさ（左上が原点、y は下向き）
# - background  背景画像のキー（フロントエンドの public/art/<background>.png）
# - backdrop    背景画像を置く範囲（今は街全体の絵を、街と同じ大きさで左上から置く）
# - walkable    歩ける石畳の範囲（多角形）。建物・水路・柵はこの外側にあるため通れない
# - paths       walkable につながる、ほかの歩ける範囲（絵の外の通り・裏道。どれか1つの中なら歩ける）
# - scenery     絵がまだ無い場所に描く仮の絵（仮の建物・坂道・提灯・場所の名前。歩ける範囲には関係しない）
# - foreground  人物の手前に重なる植栽・屋根の上の煙突など（多角形の並び）。背景のこの範囲を人物の上に描き直して前後関係をつくる
# - margin      絵の上の端より上に映してよい余白（top）。絵のいちばん上の裏道に立っても、人物の頭まで映すため
# - spawn       街に出たときの足元の位置
# - places      住民の場所（config/residents.yml の locations）のうち、街の絵の上にあるもの。名前と、住民の人数分の立ち位置（#31）。
#               立ち位置は描く位置だけで、住民がどこにいるかは Rails（playthrough の residents.location_key）が決める
# - offstage    住民の場所のうち、街の絵の外にあるもの（家）と、その呼び方。画面はこの住民を描かず、情報欄に出す
# 歩ける範囲は、街全体の絵（蝶の町、工事中の新道・3000×2098）の上で石畳を測った値。
# フロントエンドの単体テストもこのファイルを読む。
class TownMap
  DIR = Rails.root.join("config/towns")

  def self.current
    @current ||= JSON.parse(DIR.join("town-loop.json").read).freeze
  end
end
