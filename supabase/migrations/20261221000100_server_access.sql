-- Keep browser roles off the application tables, including on projects with legacy default grants.
do $$
declare
  tab text;
begin
  foreach tab in array array[
    'users', 'campaigns', 'decks', 'games', 'game_players', 'hero_cards', 'precons',
    'hero_identities', 'deck_cards', 'encounter_cards', 'synced_packs', 'rules_documents',
    'document_chunks', 'sessions', 'session_participants'
  ] loop
    execute format('alter table public.%I enable row level security', tab);
    execute format('revoke all on public.%I from public, anon, authenticated', tab);
    execute format('grant select, insert, update, delete on public.%I to service_role', tab);
  end loop;

  foreach tab in array array['users', 'campaigns', 'decks', 'games', 'sessions',
    'session_participants', 'rules_documents', 'document_chunks'] loop
    execute format('alter table public.%I alter column id set default gen_random_uuid()::text', tab);
  end loop;
end $$;

-- Existing timestamps are millisecond UTC timestamps without time zone.
create function public.mc_revision() returns trigger language plpgsql
set search_path = '' as $$
begin
  new.updated_at := greatest(clock_timestamp() at time zone 'UTC', old.updated_at + interval '1 millisecond');
  return new;
end $$;
revoke execute on function public.mc_revision() from public, anon, authenticated;

do $$
declare
  tab text;
begin
  foreach tab in array array['users', 'decks', 'sessions'] loop
    execute format('alter table public.%I alter column updated_at set default (now() at time zone ''UTC'')', tab);
    execute format('create trigger mc_revision before update on public.%I for each row execute function public.mc_revision()', tab);
  end loop;
end $$;

-- Only map column names. Nested deck, guide and snapshot JSON is application data.
create function public.mc_row(p_row jsonb) returns jsonb language sql stable strict
set search_path = '' as $$
  select jsonb_object_agg(
    case when key like '%\_%' then
      left(key, 1) || substr(replace(initcap(key), '_', ''), 2)
    else key end,
    case when key in ('created_at','updated_at','joined_at','synced_at') then
      to_jsonb(to_char((value #>> '{}')::timestamp, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'))
    else value end
  )
  from jsonb_each(p_row)
$$;
revoke execute on function public.mc_row(jsonb) from public, anon, authenticated;
grant execute on function public.mc_row(jsonb) to service_role;
