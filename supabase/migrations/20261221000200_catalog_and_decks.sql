-- Aggregate in SQL so a full catalog is not truncated at the Data API row limit.
create function public.mc_cards(
  p_scope text, p_heroes text[] default '{}', p_ids text[] default '{}'
) returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(c order by c.name, c."setPosition", c.id), '[]')
  from (
    select id, name, aspect, attack, attack_consequential as "attackConsequential",
      base_threat as "baseThreat", base_threat_fixed as "baseThreatFixed",
      base_threat_star as "baseThreatStar", cost, deck_limit as "deckLimit", health,
      hero_id as "heroId", image_url as "imageUrl", is_permanent as "isPermanent",
      is_unique as "isUnique", pack_code as "packCode", pack_name as "packName", quantity,
      resource_energy as "resourceEnergy", resource_mental as "resourceMental",
      resource_physical as "resourcePhysical", resource_wild as "resourceWild",
      set_position as "setPosition", set_type as "setType", text, thwart,
      thwart_consequential as "thwartConsequential", traits, type
    from public.deck_cards
    where case p_scope
      when 'all' then true
      when 'general' then hero_id is null
      when 'heroes' then hero_id is not null
      when 'pool' then hero_id = any(p_heroes) or (hero_id is null and set_type is null)
      when 'deck' then hero_id = any(p_heroes) or name in (select name from public.deck_cards where id = any(p_ids))
      when 'kit' then hero_id = any(p_heroes)
    end
  ) c
$$;

create function public.mc_browse_facets() returns jsonb language sql stable
set search_path = '' as $$
  select jsonb_build_object(
    'releases', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name)
      order by available nulls last, position, code), '[]') from public.synced_packs),
    'heroPacks', (select coalesce(jsonb_agg(distinct pack_name), '[]') from public.deck_cards
      where hero_id is not null and pack_name is not null),
    'heroTypes', (select coalesce(jsonb_agg(distinct type), '[]') from public.deck_cards where hero_id is not null)
  )
$$;

create function public.mc_heroes(p_id text default null) returns jsonb language sql stable
set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', h.id, 'name', h.name, 'packCode', h.pack_code, 'packName', h.pack_name,
    'isMultiAspect', h.is_multi_aspect, 'starter', p.hero_id is not null,
    'identities', i.faces
  ) order by h.name, h.id), '[]')
  from public.hero_cards h
  left join public.precons p on p.hero_id = h.id
  join lateral (
    select jsonb_agg(jsonb_build_object('name', name, 'identityType', identity_type, 'imageUrl', image_url)
      order by identity_type, id) faces from public.hero_identities where hero_id = h.id
  ) i on i.faces is not null
  where p_id is null or h.id = p_id
$$;

create function public.mc_hero(p_id text) returns jsonb language sql stable
set search_path = '' as $$
  select jsonb_build_object(
    'id', h.id, 'name', h.name, 'health', h.health, 'isMultiAspect', h.is_multi_aspect,
    'packCode', h.pack_code, 'packName', h.pack_name,
    'identities', (select coalesce(jsonb_agg(public.mc_row(to_jsonb(i) - 'data_hash' - 'hero_id')
      order by i.identity_type, i.id), '[]') from public.hero_identities i where i.hero_id = h.id),
    'precon', (select jsonb_build_object('aspects', aspects, 'cards', cards) from public.precons where hero_id = h.id)
  ) from public.hero_cards h where h.id = p_id
$$;

create function public.mc_sets() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(s order by s."setName", s."setCode"), '[]') from (
    select distinct on (set_code) set_code as "setCode", set_name as "setName",
      set_type as "setType", pack_name as "packName" from public.encounter_cards
    where hero_id is null and nullif(set_name, '') is not null order by set_code, set_name, id
  ) s
$$;

create function public.mc_encounters(p_codes text[]) returns jsonb language sql stable
set search_path = '' as $$
  select coalesce(jsonb_agg(c), '[]') from (
    select attack, boost, health, is_health_per_hero as "isHealthPerHero", quantity, scheme,
      scheme_acceleration as "schemeAcceleration", set_code as "setCode", set_name as "setName",
      set_type as "setType", text, type from public.encounter_cards where hero_id is null
    and (set_type in ('villain', 'modular') or set_code = any(p_codes))
  ) c
$$;

create function public.mc_preferences(p_owner text) returns jsonb language sql stable
set search_path = '' as $$
  select coalesce(jsonb_agg(s), '[]') from (
    select p.cards from public.game_players p join public.games g on g.id = p.game_id
    where p.user_id = p_owner and p.deck_id is not null
    order by g.played_on desc, g.created_at desc, g.id desc, p.seat limit 50
  ) s
$$;

create function public.mc_home(p_owner text) returns jsonb language sql stable
set search_path = '' as $$
  select jsonb_build_object('cardCount', (select count(*) from public.deck_cards where hero_id is null),
    'recent', (select jsonb_build_object('id', id, 'name', name) from public.decks
      where user_id = p_owner order by updated_at desc, id limit 1))
$$;

create function public.mc_decks(p_owner text, p_summary boolean default false)
returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(
    jsonb_build_object('id', id, 'name', name, 'heroCardId', hero_card_id,
      'aspects', aspects, 'isPublic', is_public) ||
    case when p_summary then '{}'::jsonb else jsonb_build_object('cards',cards,'sideboard',sideboard,
      'updatedAt', to_char(updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')) end
    order by updated_at desc, id), '[]') from public.decks where user_id = p_owner
$$;

create function public.mc_owned_deck(p_id text, p_owner text) returns jsonb language sql stable
set search_path = '' as $$
  select public.mc_row(to_jsonb(d) - 'created_at') from public.decks d where id = p_id and user_id = p_owner
$$;

create function public.mc_deck_view(p_id text, p_viewer text) returns jsonb language sql stable
set search_path = '' as $$
  select jsonb_build_object(
    'id', d.id, 'name', d.name, 'isPublic', d.is_public, 'description', d.description,
    'cards', d.cards, 'sideboard', d.sideboard, 'strategy', d.strategy, 'aspects', d.aspects,
    'updatedAt', to_char(d.updated_at, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
    'owner', coalesce(d.user_id = p_viewer, false), 'author', u.name,
    'heroCard', public.mc_hero(d.hero_card_id) - 'precon')
  from public.decks d join public.users u on u.id = d.user_id
  where d.id = p_id and (d.is_public or d.user_id = p_viewer)
$$;

create function public.mc_save_deck(
  p_owner text, p_data jsonb, p_id text default null, p_version timestamptz default null,
  p_except_code text default null, p_required_hero text default null
) returns jsonb language plpgsql set search_path = '' as $$
declare
  saved public.decks;
  hero text := p_data->>'heroCardId';
  chosen public."Aspect"[];
begin
  if p_data ? 'aspects' then
    chosen := array(select jsonb_array_elements_text(p_data->'aspects')::public."Aspect");
  end if;
  if p_id is null then
    insert into public.decks (user_id, name, hero_card_id, aspects, cards, sideboard, description, strategy, is_public)
      values (p_owner, p_data->>'name', hero, chosen, p_data->'cards', coalesce(p_data->'sideboard','[]'),
        p_data->>'description', coalesce(p_data->'strategy','{}'), coalesce((p_data->>'isPublic')::boolean,false))
      returning * into saved;
  else
    update public.decks d set
      name = coalesce(p_data->>'name', d.name),
      hero_card_id = coalesce(hero, d.hero_card_id),
      aspects = coalesce(chosen, d.aspects),
      cards = coalesce(p_data->'cards', d.cards),
      sideboard = coalesce(p_data->'sideboard', d.sideboard),
      strategy = coalesce(p_data->'strategy', d.strategy),
      description = case when p_data ? 'description' then p_data->>'description' else d.description end,
      is_public = coalesce((p_data->>'isPublic')::boolean, d.is_public)
    where d.id = p_id and d.user_id = p_owner and d.updated_at = (p_version at time zone 'UTC')
      and (p_required_hero is null or d.hero_card_id = p_required_hero)
      and ((chosen is null and hero is null) or not exists (
        select 1 from public.session_participants sp join public.sessions s on s.id = sp.session_id
        where sp.deck_id = d.id and sp.is_locked and s.invite_code is distinct from p_except_code
          and (sp.hero_card_id is distinct from coalesce(hero, d.hero_card_id)
            or not (sp.aspects @> coalesce(chosen,d.aspects) and sp.aspects <@ coalesce(chosen,d.aspects)))
      ))
    returning d.* into saved;
    if not found then return null; end if;
  end if;
  return jsonb_build_object('id',saved.id,'updatedAt',to_char(saved.updated_at,'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'));
end $$;

create function public.mc_deck_exists(p_id text) returns boolean language sql stable
set search_path = '' as $$
  select exists (select 1 from public.decks where id = p_id)
$$;

create function public.mc_delete_deck(p_id text, p_owner text) returns boolean language plpgsql
set search_path = '' as $$
begin
  delete from public.decks where id = p_id and user_id = p_owner;
  return found;
end $$;

create function public.mc_precon(p_id text) returns jsonb language sql stable set search_path = '' as $$
  select public.mc_row(to_jsonb(p)) from public.precons p where hero_id = p_id
$$;

create function public.mc_training_starters() returns jsonb language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('heroId', p.hero_id, 'aspects', p.aspects, 'cards', p.cards,
    'hero', jsonb_build_object('packCode', h.pack_code)) order by p.hero_id), '[]')
  from public.precons p join public.hero_cards h on h.id = p.hero_id
$$;

create function public.mc_sync_starters(p_rows jsonb) returns void language sql set search_path = '' as $$
  insert into public.precons(hero_id, aspects, cards, source_decklist_id)
    select "heroId", aspects, cards, "sourceDecklistId"
    from jsonb_to_recordset(p_rows) as r("heroId" text, aspects public."Aspect"[], cards jsonb, "sourceDecklistId" int)
  on conflict (hero_id) do update set aspects = excluded.aspects, cards = excluded.cards,
    source_decklist_id = excluded.source_decklist_id, synced_at = now() at time zone 'UTC'
$$;

do $$
declare
  fn regprocedure;
begin
  foreach fn in array array[
    'public.mc_cards(text,text[],text[])'::regprocedure, 'public.mc_browse_facets()', 'public.mc_heroes(text)',
    'public.mc_hero(text)', 'public.mc_sets()', 'public.mc_encounters(text[])', 'public.mc_preferences(text)',
    'public.mc_home(text)', 'public.mc_decks(text,boolean)', 'public.mc_owned_deck(text,text)',
    'public.mc_deck_view(text,text)', 'public.mc_save_deck(text,jsonb,text,timestamptz,text,text)',
    'public.mc_deck_exists(text)', 'public.mc_delete_deck(text,text)', 'public.mc_precon(text)', 'public.mc_training_starters()',
    'public.mc_sync_starters(jsonb)'
  ] loop
    execute format('revoke execute on function %s from public, anon, authenticated', fn);
    execute format('grant execute on function %s to service_role', fn);
  end loop;
end $$;
