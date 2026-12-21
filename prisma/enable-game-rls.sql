-- Only the server uses these tables. No direct Supabase client policies.
BEGIN;
ALTER TABLE public.games ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.game_players ENABLE ROW LEVEL SECURITY;
COMMIT;
