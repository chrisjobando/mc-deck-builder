-- Campaign progress is available only through the owner-scoped server routes.
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
