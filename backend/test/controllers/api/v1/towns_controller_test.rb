require "test_helper"
require "minitest/mock"

class Api::V1::TownsControllerTest < ActionDispatch::IntegrationTest
  test "街の地図の定義を JSON で返す" do
    get "/api/v1/town"

    assert_response :success
    assert_equal "application/json", response.media_type
    body = response.parsed_body
    assert_equal "town-loop", body["id"]
    assert_equal({ "width" => 3000, "height" => 2098 }, body["size"])
    assert_equal "town", body["background"]
    assert_equal({ "x" => 0, "y" => 0, "width" => 3000, "height" => 2098 }, body["backdrop"])
    assert_equal({ "x" => 1600, "y" => 1300 }, body["spawn"])
  end

  test "歩ける範囲・道・植栽は、街の中に収まる3点以上の多角形" do
    get "/api/v1/town"

    body = response.parsed_body
    width, height = body["size"].values_at("width", "height")
    polygons = { "walkable" => body["walkable"] }
    body["paths"].each_with_index { |p, i| polygons["paths[#{i}]"] = p }
    body["foreground"].each_with_index { |p, i| polygons["foreground[#{i}]"] = p }
    assert_operator body["paths"].size, :>=, 1
    polygons.each do |key, polygon|
      assert_operator polygon.size, :>=, 3, key
      polygon.each do |x, y|
        assert x.between?(0, width), "#{key}: x=#{x}"
        assert y.between?(0, height), "#{key}: y=#{y}"
      end
    end
  end

  test "仮の建物の中は歩ける範囲に入らない" do
    get "/api/v1/town"

    body = response.parsed_body
    areas = [ body["walkable"], *body["paths"] ]
    assert_kind_of Array, body["scenery"] # いまの地図は仮の建物が無い（空でも配列で返す）
    body["scenery"].select { |s| s["kind"] == "building" }.each do |s|
      x, y, w, h = s["rect"]
      assert areas.none? { |a| point_inside?([ x + w / 2.0, y + h / 2.0 ], a) }, s["name"]
    end
  end

  test "絵の上の余白は0以上の数" do
    get "/api/v1/town"

    assert_operator response.parsed_body.dig("margin", "top"), :>=, 0
  end

  test "出現位置は歩ける範囲の中にある" do
    get "/api/v1/town"

    body = response.parsed_body
    assert point_inside?(body["spawn"].values_at("x", "y"), body["walkable"])
  end

  # #31：住民の場所（config/residents.yml の locations）は、街の絵の上の場所（places）か、絵の外の場所（offstage）の
  # どちらか一方に必ずある。画面は location_key をこの表で引くだけで、知らない場所を推測で描かない
  test "住民の場所は、街の絵の上（places）か絵の外（offstage）のどちらか一方にだけある" do
    get "/api/v1/town"

    body = response.parsed_body
    places, offstage = body.fetch("places"), body.fetch("offstage")
    assert_equal [], places.keys & offstage.keys
    assert_equal ResidentCatalog.locations.sort, (places.keys + offstage.keys).sort
    assert_equal({ "home_a" => "家", "home_b" => "家", "home_c" => "家" }, offstage)
  end

  test "絵の上の場所には、名前と、歩ける範囲の中にある住民3人分の立ち位置がある" do
    get "/api/v1/town"

    body = response.parsed_body
    assert_equal({ "plaza" => "広場", "shop" => "店" }, body.fetch("places").transform_values { _1["name"] })
    body.fetch("places").each do |key, place|
      stands = place.fetch("stands")
      assert_equal ResidentCatalog.keys.size, stands.size, key
      stands.each { assert point_inside?(_1.values_at("x", "y"), body["walkable"]), "#{key}: #{_1}" }
    end
  end

  private

  # 偶奇判定（フロントエンドの core/world.ts の inside と同じ規則）
  def point_inside?((x, y), polygon)
    inside = false
    polygon.each_with_index do |a, i|
      b = polygon[i - 1]
      if (a[1] > y) != (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]).fdiv(b[1] - a[1]) + a[0]
        inside = !inside
      end
    end
    inside
  end

  # #30 画面で「住民の行動判断はAI・会話は決まった返事」を区別して出すため、いまの判断の作り手を返す
  test "住民の判断の方式を返す：決まった応答のときは fixed、会話はいつも fixed" do
    get "/api/v1/town"

    assert_equal({ "decisions" => "fixed", "conversation" => "fixed" }, response.parsed_body["ai"])
  end

  test "住民の判断の作り手が実LLM（費用のかかる作り手）のときは decisions が llm" do
    llm = LlmResponder.new(client: Object.new, config: LlmResponder.config)
    ResidentResponder.stub(:default, llm) { get "/api/v1/town" }

    assert_equal({ "decisions" => "llm", "conversation" => "fixed" }, response.parsed_body["ai"])
  end

  test "会話の返事の作り手が実LLM のときは conversation が llm（#32）" do
    llm = LlmConversationResponder.new(client: Object.new)
    ConversationResponder.stub(:default, llm) { get "/api/v1/town" }

    assert_equal({ "decisions" => "fixed", "conversation" => "llm" }, response.parsed_body["ai"])
  end
end
