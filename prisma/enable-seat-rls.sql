-- Only the server may read and manage participants, requests and protected cards.
ALTER TABLE public.session_participants ENABLE ROW LEVEL SECURITY;
