-- Empty projects only. Existing 1.0.0 databases must verify and mark this baseline applied.
SET search_path = public, extensions;
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Aspect" AS ENUM ('Basic', 'Aggression', 'Justice', 'Leadership', 'Pool', 'Protection');

-- CreateEnum
CREATE TYPE "SessionStatus" AS ENUM ('draft', 'drafting', 'building', 'completed');

-- CreateEnum
CREATE TYPE "CollectionMode" AS ENUM ('single', 'combined', 'duplicates');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT now(),
    "email" TEXT NOT NULL,
    "image" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "collection_tracking" BOOLEAN NOT NULL DEFAULT true,
    "ownedPacks" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_admin" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "users_email_key" UNIQUE ("email")
);

-- CreateTable
CREATE TABLE "campaigns" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "pack_code" TEXT NOT NULL,
    "scenarios" TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "decks" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "cards" JSONB NOT NULL DEFAULT '[]',
    "sideboard" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT now(),
    "description" TEXT,
    "strategy" JSONB NOT NULL DEFAULT '{}',
    "hero_card_id" TEXT NOT NULL,
    "is_public" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "user_id" TEXT NOT NULL,
    "aspects" "Aspect"[] DEFAULT ARRAY[]::"Aspect"[],

    CONSTRAINT "decks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "games" (
    "id" TEXT NOT NULL,
    "campaign_id" TEXT,
    "recorder_id" TEXT NOT NULL,
    "session_id" TEXT,
    "session_name" TEXT,
    "played_on" DATE NOT NULL,
    "won" BOOLEAN NOT NULL,
    "villain_set_code" TEXT NOT NULL,
    "villain_name" TEXT NOT NULL,
    "expert" BOOLEAN NOT NULL,
    "modular_set_codes" TEXT[],
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "games_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "game_players" (
    "game_id" TEXT NOT NULL,
    "seat" INTEGER NOT NULL,
    "user_id" TEXT,
    "hero_card_id" TEXT NOT NULL,
    "hero_name" TEXT NOT NULL,
    "aspects" "Aspect"[],
    "deck_id" TEXT,
    "deck_name" TEXT,
    "cards" JSONB NOT NULL DEFAULT '[]',

    CONSTRAINT "game_players_pkey" PRIMARY KEY ("game_id","seat")
);

-- CreateTable
CREATE TABLE "hero_cards" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "health" INTEGER NOT NULL,
    "is_multi_aspect" BOOLEAN NOT NULL DEFAULT false,
    "pack_code" TEXT,
    "pack_name" TEXT,
    "synced_at" TIMESTAMP(3) NOT NULL DEFAULT now(),
    "data_hash" TEXT,
    "card_set_code" TEXT,

    CONSTRAINT "hero_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "precons" (
    "hero_id" TEXT NOT NULL,
    "aspects" "Aspect"[],
    "cards" JSONB NOT NULL,
    "source_decklist_id" INTEGER NOT NULL,
    "synced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "precons_pkey" PRIMARY KEY ("hero_id")
);

-- CreateTable
CREATE TABLE "hero_identities" (
    "id" TEXT NOT NULL,
    "hero_id" TEXT NOT NULL,
    "identity_type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "attack" INTEGER,
    "defense" INTEGER,
    "hand_size" INTEGER,
    "image_url" TEXT,
    "recover" INTEGER,
    "text" TEXT,
    "thwart" INTEGER,
    "traits" TEXT,
    "data_hash" TEXT,

    CONSTRAINT "hero_identities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deck_cards" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "aspect" TEXT,
    "attack" INTEGER,
    "attack_consequential" INTEGER,
    "base_threat" INTEGER,
    "base_threat_fixed" BOOLEAN NOT NULL DEFAULT false,
    "base_threat_star" BOOLEAN NOT NULL DEFAULT false,
    "cost" INTEGER,
    "deck_limit" INTEGER NOT NULL DEFAULT 3,
    "health" INTEGER,
    "hero_id" TEXT,
    "image_url" TEXT,
    "is_unique" BOOLEAN NOT NULL DEFAULT false,
    "pack_code" TEXT,
    "pack_name" TEXT,
    "synced_at" TIMESTAMP(3) NOT NULL DEFAULT now(),
    "text" TEXT,
    "thwart" INTEGER,
    "thwart_consequential" INTEGER,
    "traits" TEXT,
    "type" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "data_hash" TEXT,
    "resource_energy" INTEGER,
    "resource_mental" INTEGER,
    "resource_physical" INTEGER,
    "resource_wild" INTEGER,
    "is_permanent" BOOLEAN NOT NULL DEFAULT false,
    "set_type" TEXT,
    "set_position" INTEGER,

    CONSTRAINT "deck_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "encounter_cards" (
    "id" TEXT NOT NULL,
    "hero_id" TEXT,
    "set_code" TEXT NOT NULL,
    "set_name" TEXT,
    "set_type" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "text" TEXT,
    "traits" TEXT,
    "attack" INTEGER,
    "health" INTEGER,
    "scheme" INTEGER,
    "base_threat" INTEGER,
    "base_threat_fixed" BOOLEAN NOT NULL DEFAULT false,
    "base_threat_per_group" BOOLEAN NOT NULL DEFAULT false,
    "is_health_per_hero" BOOLEAN NOT NULL DEFAULT false,
    "scheme_acceleration" INTEGER,
    "boost" INTEGER,
    "image_url" TEXT,
    "pack_code" TEXT,
    "pack_name" TEXT,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "data_hash" TEXT,
    "synced_at" TIMESTAMP(3) NOT NULL DEFAULT now(),
    "set_position" INTEGER,

    CONSTRAINT "encounter_cards_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "synced_packs" (
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "available" TEXT,
    "known" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "data_hash" TEXT NOT NULL,
    "synced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "synced_packs_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "rules_documents" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT now(),
    "section" TEXT,

    CONSTRAINT "rules_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_chunks" (
    "id" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "chunk_index" INTEGER NOT NULL,
    "document_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "embedding" vector(768),

    CONSTRAINT "document_chunks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "campaign_id" TEXT,
    "name" TEXT NOT NULL,
    "collection_owner_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT now(),
    "host_id" TEXT NOT NULL,
    "invite_code" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "collection_mode" "CollectionMode" NOT NULL DEFAULT 'combined',
    "status" "SessionStatus" NOT NULL DEFAULT 'draft',
    "villain_set_code" TEXT,
    "modular_set_codes" TEXT[] NOT NULL DEFAULT '{}'::TEXT[],

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "sessions_invite_code_key" UNIQUE ("invite_code")
);

-- CreateTable
CREATE TABLE "session_participants" (
    "id" TEXT NOT NULL,
    "managed_name" TEXT,
    "requested_by_id" TEXT,
    "reserved" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "session_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "deck_id" TEXT,
    "hero_card_id" TEXT,
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT now(),
    "aspects" "Aspect"[] DEFAULT ARRAY[]::"Aspect"[],
    "is_locked" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "session_participants_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "campaigns_owner_id_created_at_idx" ON "campaigns"("owner_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "games_session_id_key" ON "games"("session_id");

-- CreateIndex
CREATE INDEX "games_recorder_id_played_on_idx" ON "games"("recorder_id", "played_on");

-- CreateIndex
CREATE INDEX "games_campaign_id_idx" ON "games"("campaign_id");

-- CreateIndex
CREATE INDEX "game_players_user_id_game_id_idx" ON "game_players"("user_id", "game_id");

-- CreateIndex
CREATE INDEX "sessions_campaign_id_idx" ON "sessions"("campaign_id");

-- CreateIndex
CREATE INDEX "session_participants_requested_by_id_idx" ON "session_participants"("requested_by_id");

-- AddForeignKey
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decks" ADD CONSTRAINT "decks_hero_card_id_fkey" FOREIGN KEY ("hero_card_id") REFERENCES "hero_cards"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decks" ADD CONSTRAINT "decks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "games" ADD CONSTRAINT "games_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "games" ADD CONSTRAINT "games_recorder_id_fkey" FOREIGN KEY ("recorder_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "games" ADD CONSTRAINT "games_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_players" ADD CONSTRAINT "game_players_game_id_fkey" FOREIGN KEY ("game_id") REFERENCES "games"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "game_players" ADD CONSTRAINT "game_players_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "precons" ADD CONSTRAINT "precons_hero_id_fkey" FOREIGN KEY ("hero_id") REFERENCES "hero_cards"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hero_identities" ADD CONSTRAINT "hero_identities_hero_id_fkey" FOREIGN KEY ("hero_id") REFERENCES "hero_cards"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deck_cards" ADD CONSTRAINT "deck_cards_hero_id_fkey" FOREIGN KEY ("hero_id") REFERENCES "hero_cards"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "encounter_cards" ADD CONSTRAINT "encounter_cards_hero_id_fkey" FOREIGN KEY ("hero_id") REFERENCES "hero_cards"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_chunks" ADD CONSTRAINT "document_chunks_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "rules_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_collection_owner_id_fkey" FOREIGN KEY ("collection_owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_host_id_fkey" FOREIGN KEY ("host_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_participants" ADD CONSTRAINT "session_participants_deck_id_fkey" FOREIGN KEY ("deck_id") REFERENCES "decks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_participants" ADD CONSTRAINT "session_participants_hero_card_id_fkey" FOREIGN KEY ("hero_card_id") REFERENCES "hero_cards"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_participants" ADD CONSTRAINT "session_participants_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_participants" ADD CONSTRAINT "session_participants_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "session_participants" ADD CONSTRAINT "session_participants_requested_by_id_fkey" FOREIGN KEY ("requested_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_players ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.session_participants ENABLE ROW LEVEL SECURITY;

RESET search_path;
