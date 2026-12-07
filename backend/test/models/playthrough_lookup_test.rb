require "test_helper"

# #36 で街の取り出しを guest.playthroughs 経由から直接読む形に変えた。そのゲスト本人の街だけを、
# 進行中・終わった街の同じ選び方で返すこと。ゲストが無い（nil）ときに、ゲストを持たない街（ユーザーの街）を返さないこと
class PlaythroughLookupTest < ActiveSupport::TestCase
  include TestData

  def user = @user ||= User.create!(email: "owner@example.com", password: "password123")
  def user_playthrough(**attrs) = Playthrough.create!({ user_id: user.id, mission_key: Playthrough::MISSION }.merge(attrs))

  test "進行中の街：そのゲスト本人の進行中の街だけ。終わった街・別のゲスト・ユーザーの街は返さない" do
    guest, other = new_guest, new_guest
    empty_playthrough(guest: guest, status: "finished", finished_at: 1.hour.ago)
    empty_playthrough(guest: other)
    user_playthrough
    assert_nil Playthrough.current_for(guest)
    mine = empty_playthrough(guest: guest)
    assert_equal mine, Playthrough.current_for(guest)
  end

  test "最後に終えた街：そのゲスト本人の終わった街のうち、終えた時刻が新しいもの" do
    guest, other = new_guest, new_guest
    older = empty_playthrough(guest: guest, status: "finished", finished_at: 2.hours.ago)
    newer = empty_playthrough(guest: guest, status: "finished", finished_at: 1.hour.ago)
    empty_playthrough(guest: guest) # 進行中は対象外
    empty_playthrough(guest: other, status: "finished", finished_at: 1.minute.ago)
    user_playthrough(status: "finished", finished_at: Time.current)
    assert_equal newer, Playthrough.last_finished_for(guest)
    refute_equal older, Playthrough.last_finished_for(guest)
  end

  test "ゲストが無い（nil）ときは、ゲストを持たない街（ユーザーの街）を返さずに失敗する" do
    user_playthrough
    user_playthrough(status: "finished", finished_at: Time.current)
    assert_raises(NoMethodError) { Playthrough.current_for(nil) }
    assert_raises(NoMethodError) { Playthrough.last_finished_for(nil) }
  end
end
