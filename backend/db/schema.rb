# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.1].define(version: 2026_12_04_000001) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"

  create_table "ai_budget_months", force: :cascade do |t|
    t.string "month", null: false
    t.bigint "limit_micro_yen", null: false
    t.bigint "reserved_micro_yen", default: 0, null: false
    t.bigint "spent_micro_yen", default: 0, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["month"], name: "index_ai_budget_months_on_month", unique: true
    t.check_constraint "limit_micro_yen > 0 AND reserved_micro_yen >= 0 AND spent_micro_yen >= 0", name: "ai_budget_months_amounts"
    t.check_constraint "month::text ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'::text", name: "ai_budget_months_month_format"
  end

  create_table "ai_calls", force: :cascade do |t|
    t.bigint "playthrough_id"
    t.bigint "time_slot_run_id"
    t.integer "attempt"
    t.integer "base_state_version"
    t.integer "base_time_index"
    t.string "applied"
    t.bigint "guest_id"
    t.bigint "user_id"
    t.bigint "ai_budget_month_id", null: false
    t.string "request_id", null: false
    t.string "purpose", null: false
    t.string "status", default: "reserved", null: false
    t.string "price_version", null: false
    t.integer "input_tokens_counted", null: false
    t.integer "max_output_tokens", null: false
    t.bigint "reserved_cost_micro_yen", null: false
    t.bigint "actual_cost_micro_yen"
    t.integer "input_tokens"
    t.integer "output_tokens"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["ai_budget_month_id"], name: "index_ai_calls_on_ai_budget_month_id"
    t.index ["guest_id"], name: "index_ai_calls_on_guest_id"
    t.index ["playthrough_id"], name: "index_ai_calls_on_playthrough_id"
    t.index ["playthrough_id"], name: "index_ai_calls_one_pending_conversation", unique: true, where: "(((purpose)::text = 'conversation'::text) AND ((applied)::text = 'pending'::text))"
    t.index ["request_id"], name: "index_ai_calls_on_request_id", unique: true
    t.index ["time_slot_run_id"], name: "index_ai_calls_on_time_slot_run_id"
    t.index ["user_id"], name: "index_ai_calls_on_user_id"
    t.check_constraint "(status::text <> ALL (ARRAY['succeeded'::character varying, 'unknown'::character varying]::text[])) OR actual_cost_micro_yen IS NOT NULL", name: "ai_calls_settled_cost"
    t.check_constraint "applied IS NULL OR (applied::text = ANY (ARRAY['pending'::character varying, 'applied'::character varying, 'discarded'::character varying]::text[]))", name: "ai_calls_applied"
    t.check_constraint "input_tokens_counted >= 0 AND max_output_tokens > 0", name: "ai_calls_tokens"
    t.check_constraint "purpose::text = ANY (ARRAY['decision'::character varying, 'conversation'::character varying, 'summary'::character varying, 'dev'::character varying]::text[])", name: "ai_calls_purpose"
    t.check_constraint "reserved_cost_micro_yen >= 0 AND (actual_cost_micro_yen IS NULL OR actual_cost_micro_yen >= 0)", name: "ai_calls_costs"
    t.check_constraint "status::text <> 'unknown'::text OR actual_cost_micro_yen = reserved_cost_micro_yen", name: "ai_calls_unknown_full"
    t.check_constraint "status::text = ANY (ARRAY['reserved'::character varying, 'succeeded'::character varying, 'failed'::character varying, 'unknown'::character varying]::text[])", name: "ai_calls_status"
  end

  create_table "conversation_messages", force: :cascade do |t|
    t.bigint "playthrough_id", null: false
    t.integer "time_index", null: false
    t.string "speaker_key", null: false
    t.string "listener_key", null: false
    t.text "body", null: false
    t.bigint "ai_call_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "conversation_id"
    t.index ["ai_call_id"], name: "index_conversation_messages_on_ai_call_id"
    t.index ["conversation_id"], name: "index_conversation_messages_on_conversation_id"
    t.index ["playthrough_id"], name: "index_conversation_messages_on_playthrough_id"
    t.check_constraint "time_index >= 0 AND time_index <= 14", name: "conversation_messages_time_index"
  end

  create_table "conversations", force: :cascade do |t|
    t.bigint "playthrough_id", null: false
    t.string "resident_key", null: false
    t.string "topic", null: false
    t.integer "time_index", null: false
    t.integer "base_state_version", null: false
    t.string "status", default: "pending", null: false
    t.string "request_id", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["playthrough_id", "request_id"], name: "index_conversations_on_playthrough_id_and_request_id", unique: true
    t.index ["playthrough_id", "time_index"], name: "index_conversations_one_per_time_slot", unique: true, where: "((status)::text = ANY ((ARRAY['pending'::character varying, 'answered'::character varying])::text[]))"
    t.index ["playthrough_id"], name: "index_conversations_on_playthrough_id"
    t.index ["playthrough_id"], name: "index_conversations_one_pending_per_playthrough", unique: true, where: "((status)::text = 'pending'::text)"
    t.check_constraint "status::text = ANY (ARRAY['pending'::character varying, 'answered'::character varying, 'discarded'::character varying]::text[])", name: "conversations_status"
    t.check_constraint "time_index >= 0 AND time_index <= 14", name: "conversations_time_index"
  end

  create_table "guests", force: :cascade do |t|
    t.string "token_digest", null: false
    t.datetime "expires_at"
    t.datetime "last_seen_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["token_digest"], name: "index_guests_on_token_digest", unique: true
  end

  create_table "memories", force: :cascade do |t|
    t.bigint "resident_id", null: false
    t.string "fact_key", null: false
    t.text "content", null: false
    t.text "interpretation"
    t.string "source", null: false
    t.integer "acquired_time_index"
    t.bigint "source_event_id"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["resident_id", "fact_key"], name: "index_memories_on_resident_id_and_fact_key", unique: true
    t.index ["resident_id"], name: "index_memories_on_resident_id"
    t.index ["source_event_id"], name: "index_memories_on_source_event_id"
    t.check_constraint "source::text = ANY (ARRAY['witnessed'::character varying, 'told'::character varying, 'initial'::character varying, 'rumor'::character varying]::text[])", name: "memories_source"
  end

  create_table "playthroughs", force: :cascade do |t|
    t.bigint "user_id"
    t.bigint "guest_id"
    t.string "mission_key", null: false
    t.string "status", default: "in_progress", null: false
    t.integer "time_index", default: 0, null: false
    t.integer "interventions_used", default: 0, null: false
    t.integer "state_version", default: 0, null: false
    t.integer "festival_progress", default: 0, null: false
    t.string "result"
    t.string "character_key"
    t.string "outfit_key"
    t.float "player_x"
    t.float "player_y"
    t.datetime "position_saved_at"
    t.datetime "saved_at"
    t.datetime "finished_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["guest_id", "mission_key"], name: "index_playthroughs_one_in_progress_per_guest", unique: true, where: "((status)::text = 'in_progress'::text)"
    t.index ["guest_id"], name: "index_playthroughs_on_guest_id"
    t.index ["user_id", "mission_key"], name: "index_playthroughs_one_in_progress_per_user", unique: true, where: "((status)::text = 'in_progress'::text)"
    t.index ["user_id"], name: "index_playthroughs_on_user_id"
    t.check_constraint "(user_id IS NULL) <> (guest_id IS NULL)", name: "playthroughs_one_owner"
    t.check_constraint "interventions_used >= 0 AND interventions_used <= 3", name: "playthroughs_interventions_used"
    t.check_constraint "result IS NULL OR (result::text = ANY (ARRAY['success'::character varying, 'failure'::character varying]::text[]))", name: "playthroughs_result"
    t.check_constraint "state_version >= 0", name: "playthroughs_state_version"
    t.check_constraint "status::text = ANY (ARRAY['in_progress'::character varying, 'shelved'::character varying, 'finished'::character varying, 'abandoned'::character varying]::text[])", name: "playthroughs_status"
    t.check_constraint "time_index >= 0 AND time_index <= 14", name: "playthroughs_time_index"
  end

  create_table "relationships", force: :cascade do |t|
    t.bigint "playthrough_id", null: false
    t.string "from_key", null: false
    t.string "toward_key", null: false
    t.integer "affinity", default: 0, null: false
    t.string "note"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["playthrough_id", "from_key", "toward_key"], name: "index_relationships_on_pair", unique: true
    t.index ["playthrough_id"], name: "index_relationships_on_playthrough_id"
    t.check_constraint "from_key::text <> toward_key::text", name: "relationships_not_self"
  end

  create_table "residents", force: :cascade do |t|
    t.bigint "playthrough_id", null: false
    t.string "key", null: false
    t.string "location_key"
    t.jsonb "current_plan"
    t.integer "plan_time_index"
    t.jsonb "goal_progress", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["playthrough_id", "key"], name: "index_residents_on_playthrough_id_and_key", unique: true
    t.index ["playthrough_id"], name: "index_residents_on_playthrough_id"
    t.check_constraint "key::text = ANY (ARRAY['a'::character varying, 'b'::character varying, 'c'::character varying]::text[])", name: "residents_key_in_catalog"
  end

  create_table "sessions", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.string "ip_address"
    t.string "user_agent"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["user_id"], name: "index_sessions_on_user_id"
  end

  create_table "time_slot_runs", force: :cascade do |t|
    t.bigint "playthrough_id", null: false
    t.integer "time_index", null: false
    t.string "status", null: false
    t.integer "attempt", default: 1, null: false
    t.integer "base_state_version", null: false
    t.string "suspend_reason"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["playthrough_id", "time_index"], name: "index_time_slot_runs_on_playthrough_id_and_time_index", unique: true
    t.index ["playthrough_id"], name: "index_time_slot_runs_one_running", unique: true, where: "((status)::text = 'running'::text)"
    t.check_constraint "attempt >= 1", name: "time_slot_runs_attempt"
    t.check_constraint "status::text = ANY (ARRAY['running'::character varying, 'confirmed'::character varying, 'suspended'::character varying, 'failed'::character varying]::text[])", name: "time_slot_runs_status"
    t.check_constraint "suspend_reason IS NULL OR (suspend_reason::text = ANY (ARRAY['budget'::character varying, 'network'::character varying, 'unknown_result'::character varying, 'version_mismatch'::character varying, 'ai_unavailable'::character varying]::text[]))", name: "time_slot_runs_suspend_reason"
    t.check_constraint "time_index >= 0 AND time_index <= 14", name: "time_slot_runs_time_index"
  end

  create_table "users", force: :cascade do |t|
    t.string "email", null: false
    t.string "password_digest", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["email"], name: "index_users_on_email", unique: true
  end

  create_table "world_events", force: :cascade do |t|
    t.bigint "playthrough_id", null: false
    t.string "command_id", null: false
    t.string "kind", null: false
    t.string "actor_key"
    t.string "target_key"
    t.integer "time_index", null: false
    t.bigint "cause_id"
    t.string "fact_key"
    t.jsonb "payload", default: {}, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["cause_id"], name: "index_world_events_on_cause_id"
    t.index ["playthrough_id", "command_id"], name: "index_world_events_on_playthrough_id_and_command_id", unique: true
    t.index ["playthrough_id"], name: "index_world_events_on_playthrough_id"
    t.check_constraint "time_index >= 0 AND time_index <= 14", name: "world_events_time_index"
  end

  add_foreign_key "ai_calls", "ai_budget_months"
  add_foreign_key "ai_calls", "guests"
  add_foreign_key "ai_calls", "playthroughs"
  add_foreign_key "ai_calls", "time_slot_runs"
  add_foreign_key "ai_calls", "users"
  add_foreign_key "conversation_messages", "ai_calls"
  add_foreign_key "conversation_messages", "conversations"
  add_foreign_key "conversation_messages", "playthroughs"
  add_foreign_key "conversations", "playthroughs"
  add_foreign_key "memories", "residents"
  add_foreign_key "memories", "world_events", column: "source_event_id"
  add_foreign_key "playthroughs", "guests"
  add_foreign_key "playthroughs", "users"
  add_foreign_key "relationships", "playthroughs"
  add_foreign_key "residents", "playthroughs"
  add_foreign_key "sessions", "users"
  add_foreign_key "time_slot_runs", "playthroughs"
  add_foreign_key "world_events", "playthroughs"
  add_foreign_key "world_events", "world_events", column: "cause_id"
end
