-- NULL is eligible for a one-time browser import. An explicit restore is false.
alter table public.campaigns
  add column archived boolean,
  add column updated_at timestamp(3) not null default (now() at time zone 'UTC');

create trigger mc_revision before update on public.campaigns
  for each row execute function public.mc_revision();

create or replace function public.mc_campaigns(p_owner text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'name', c.name, 'packCode', c.pack_code, 'scenarios', c.scenarios,
    'archived', c.archived, 'version', public.mc_game_timestamp(c.updated_at),
    'wins', results.wins, 'losses', results.losses,
    'next', (select code from unnest(c.scenarios) with ordinality as step(code, pos)
             where not (code = any(results.cleared)) order by pos limit 1)
  ) order by c.created_at desc, c.id desc), '[]')
  from public.campaigns c
  cross join lateral (
    select count(*) filter (where won) as wins, count(*) filter (where not won) as losses,
           coalesce(array_agg(villain_set_code) filter (where won), '{}') as cleared
    from public.games where campaign_id = c.id and recorder_id = p_owner
  ) results
  where c.owner_id = p_owner
$$;

create function public.mc_campaign_import_archives(p_owner text, p_ids text[])
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  imported integer;
begin
  update public.campaigns set archived = true
  where owner_id = p_owner and id = any(p_ids) and archived is null;
  get diagnostics imported = row_count;
  return jsonb_build_object('imported', imported, 'campaigns', public.mc_campaigns(p_owner));
end
$$;

create function public.mc_campaign_manage(
  p_owner text, p_id text, p_version text, p_action text, p_name text
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  campaign public.campaigns;
  rooms text[];
begin
  if p_action = 'delete' then
    -- Match mc_game_record's room-before-campaign lock order for the FK updates.
    perform 1 from public.sessions where campaign_id = p_id and host_id = p_owner
    order by id for update;
  end if;
  select * into campaign from public.campaigns where id = p_id and owner_id = p_owner for update;
  if not found then return jsonb_build_object('status', 404); end if;
  if public.mc_game_timestamp(campaign.updated_at) is distinct from p_version then
    return jsonb_build_object('status', 409);
  end if;

  case p_action
    when 'delete' then
      rooms := array(select id from public.sessions where campaign_id = p_id and host_id = p_owner);
      -- ON DELETE SET NULL keeps games, player snapshots and sessions intact.
      delete from public.campaigns where id = p_id and owner_id = p_owner;
      return jsonb_build_object('status', 204, 'sessions', rooms);
    when 'rename' then
      if p_name is null or char_length(btrim(p_name)) not between 1 and 80 then
        return jsonb_build_object('status', 400);
      end if;
      update public.campaigns set name = btrim(p_name)
      where id = p_id and owner_id = p_owner returning * into campaign;
    when 'archive', 'restore' then
      update public.campaigns set archived = (p_action = 'archive')
      where id = p_id and owner_id = p_owner returning * into campaign;
    else
      return jsonb_build_object('status', 400);
  end case;
  return jsonb_build_object('status', 200, 'campaign', jsonb_build_object(
    'id', campaign.id, 'name', campaign.name, 'archived', campaign.archived,
    'version', public.mc_game_timestamp(campaign.updated_at)
  ));
end
$$;

revoke execute on function
  public.mc_campaigns(text), public.mc_campaign_import_archives(text,text[]),
  public.mc_campaign_manage(text,text,text,text,text)
from public, anon, authenticated;
grant execute on function
  public.mc_campaigns(text), public.mc_campaign_import_archives(text,text[]),
  public.mc_campaign_manage(text,text,text,text,text)
to service_role;