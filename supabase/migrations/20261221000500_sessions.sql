-- A session row alone isn't a version: a seat can change without a phase change,
-- and decks can be edited outside a session. Capture all three in one snapshot.
create function public.mc_session_revision(p_session text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_array(s.id, s.updated_at, (
    select jsonb_agg(jsonb_build_array(p, d.updated_at, u.updated_at) order by p.id)
    from public.session_participants p
    join public.users u on u.id = p.user_id
    left join public.decks d on d.id = p.deck_id
    where p.session_id = s.id
  ))
  from public.sessions s where s.id = p_session
$$;

create function public.mc_session(p_code text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select public.mc_row(to_jsonb(s)) || jsonb_build_object(
    'revision', public.mc_session_revision(s.id),
    'participants', coalesce((
      select jsonb_agg(public.mc_row(to_jsonb(p)) || jsonb_build_object(
        'user', jsonb_build_object(
          'id', u.id, 'name', u.name, 'image', u.image,
          'collectionTracking', u.collection_tracking, 'ownedPacks', u."ownedPacks"
        ),
        'requestedBy', case when r.id is not null then jsonb_build_object('id', r.id, 'name', r.name) end,
        'heroCard', case when h.id is not null then jsonb_build_object(
          'id', h.id, 'name', h.name, 'health', h.health, 'isMultiAspect', h.is_multi_aspect,
          'identities', coalesce((
            select jsonb_agg(jsonb_build_object(
              'identityType', i.identity_type, 'imageUrl', i.image_url, 'name', i.name, 'traits', i.traits
            ) order by i.id)
            from public.hero_identities i where i.hero_id = h.id
          ), '[]'::jsonb)
        ) end,
        'deck', case when d.id is not null then public.mc_row(to_jsonb(d)) end
      ) order by p.joined_at, p.id)
      from public.session_participants p
      join public.users u on u.id = p.user_id
      left join public.users r on r.id = p.requested_by_id
      left join public.hero_cards h on h.id = p.hero_card_id
      left join lateral (
        select id, name, cards, sideboard, aspects, hero_card_id, user_id, updated_at
        from public.decks where id = p.deck_id
      ) d on true
      where p.session_id = s.id
    ), '[]'::jsonb)
  ) from public.sessions s where s.invite_code = p_code
$$;

create function public.mc_session_list(p_actor text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'inviteCode', s.invite_code, 'name', s.name, 'hostId', s.host_id, 'status', s.status,
    'villainSetCode', s.villain_set_code, '_count', jsonb_build_object('participants', roster.total)
  ) order by s.updated_at desc), '[]'::jsonb)
  from public.sessions s
  cross join lateral (
    select count(*) as total, bool_or(p.user_id = p_actor) as member
    from public.session_participants p where p.session_id = s.id
  ) roster
  where s.host_id = p_actor or roster.member
$$;

create function public.mc_session_has_result(p_session text, p_actor text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from public.games g join public.game_players gp on gp.game_id = g.id
    where g.session_id = p_session and gp.user_id = p_actor
  )
$$;

create function public.mc_session_hero(p_id text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('id', h.id, 'isMultiAspect', h.is_multi_aspect)
  from public.hero_cards h
  where h.id = p_id and exists (select 1 from public.hero_identities i where i.hero_id = h.id)
$$;

create function public.mc_session_create(
  p_host text, p_code text, p_settings jsonb, p_campaign text default null, p_plan jsonb default null
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_id text;
  v_next text;
  v_villain text := p_settings ->> 'villainSetCode';
begin
  if p_campaign is not null then
    v_next := public.mc_campaign_next(p_campaign, p_host);
    if v_next is null and not exists (
      select 1 from public.campaigns where id = p_campaign and owner_id = p_host
    ) then return jsonb_build_object('error', 404); end if;
    if v_next is null or v_next is distinct from v_villain then
      return jsonb_build_object('error', 409);
    end if;
  elsif p_plan is not null then
    if v_villain is null or v_villain is distinct from p_plan #>> '{scenarios,0}' then
      return jsonb_build_object('error', 409);
    end if;
    p_campaign := public.mc_campaign_create(p_host, p_plan) ->> 'id';
  end if;
  insert into public.sessions (
    host_id, invite_code, campaign_id, name, collection_mode, collection_owner_id, villain_set_code, modular_set_codes
  ) values (
    p_host, p_code, p_campaign, p_settings ->> 'name',
    (p_settings ->> 'collectionMode')::public."CollectionMode", p_settings ->> 'collectionOwnerId',
    v_villain, array(select jsonb_array_elements_text(p_settings -> 'modularSetCodes'))
  ) returning id into v_id;
  insert into public.session_participants (session_id, user_id) values (v_id, p_host);
  return jsonb_build_object('id', v_id, 'inviteCode', p_code);
end
$$;

create function public.mc_session_join(p_code text, p_actor text)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  v_room public.sessions;
begin
  select * into v_room from public.sessions where invite_code = p_code for update;
  if not found then return 'missing'; end if;
  if exists (select 1 from public.session_participants where session_id = v_room.id and user_id = p_actor)
    then return 'member'; end if;
  if v_room.status not in ('draft', 'drafting') then return 'closed'; end if;
  if (select count(*) from public.session_participants where session_id = v_room.id) >= 4
    then return 'full'; end if;
  insert into public.session_participants (session_id, user_id) values (v_room.id, p_actor);
  return 'joined';
end
$$;

-- Validate the exact roster used for the server-side rules. Lock decks in ID
-- order, including a prospective pick, so shared decks cannot race a commit.
create function public.mc_session_lock(p_code text, p_revision jsonb, p_deck text default null)
returns public.sessions language plpgsql security invoker set search_path = '' as $$
declare
  v_room public.sessions;
begin
  select * into v_room from public.sessions where invite_code = p_code for update;
  if not found then return null; end if;
  perform 1 from public.session_participants where session_id = v_room.id order by id for update;
  perform 1 from public.decks where id = p_deck or id in (
    select deck_id from public.session_participants where session_id = v_room.id
  ) order by id for no key update;
  perform 1 from public.users where id in (
    select user_id from public.session_participants where session_id = v_room.id
  ) order by id for share;
  if public.mc_session_revision(v_room.id) is distinct from p_revision then return null; end if;
  return v_room;
end
$$;

create function public.mc_session_host(
  p_code text, p_revision jsonb, p_actor text, p_action text, p_data jsonb default '{}'
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  v_room public.sessions := public.mc_session_lock(p_code, p_revision);
  v_status public."SessionStatus";
begin
  if v_room.id is null or p_actor is distinct from v_room.host_id then return false; end if;
  if p_action = 'delete' then
    delete from public.session_participants where session_id = v_room.id;
    delete from public.sessions where id = v_room.id;
  elsif p_action = 'settings' and v_room.status = 'draft' then
    if v_room.campaign_id is not null and v_room.villain_set_code is distinct from p_data ->> 'villainSetCode'
      then return false; end if;
    if p_data ->> 'collectionOwnerId' is not null and not exists (
      select 1 from public.session_participants
      where session_id = v_room.id and user_id = p_data ->> 'collectionOwnerId'
    ) then return false; end if;
    update public.sessions set
      name = p_data ->> 'name',
      collection_mode = (p_data ->> 'collectionMode')::public."CollectionMode",
      collection_owner_id = p_data ->> 'collectionOwnerId',
      villain_set_code = p_data ->> 'villainSetCode',
      modular_set_codes = array(select jsonb_array_elements_text(p_data -> 'modularSetCodes'))
    where id = v_room.id;
  elsif p_action = 'status' then
    v_status := (p_data ->> 'status')::public."SessionStatus";
    if v_status is null or not (
      (v_room.status = 'draft' and v_status = 'drafting') or
      (v_room.status = 'drafting' and v_status in ('draft', 'building')) or
      (v_room.status = 'building' and v_status in ('drafting', 'completed')) or
      (v_room.status = 'completed' and v_status = 'building')
    ) then return false; end if;
    -- Domain legality is checked by the server against this exact revision.
    if v_status in ('building', 'completed') and not (
      select count(*) between 1 and 4
        and count(distinct p.hero_card_id) = count(*)
        and bool_and(p.is_locked and (v_status <> 'completed' or p.deck_id is not null))
      from public.session_participants p where p.session_id = v_room.id
    ) then return false; end if;
    update public.sessions set status = v_status where id = v_room.id;
  else
    return false;
  end if;
  return true;
end
$$;

create function public.mc_session_pick(
  p_code text, p_revision jsonb, p_actor text, p_seat text, p_data jsonb
) returns integer language plpgsql security invoker set search_path = '' as $$
declare
  v_room public.sessions := public.mc_session_lock(p_code, p_revision, p_data ->> 'deckId');
  v_player public.session_participants;
  v_deck public.decks;
  v_hero text;
begin
  if v_room.id is null or v_room.status not in ('draft', 'drafting') then return 409; end if;
  select * into v_player from public.session_participants
  where session_id = v_room.id and id = p_seat and user_id = p_actor
    and (managed_name is null or p_actor = v_room.host_id);
  if not found then return 403; end if;
  v_hero := v_player.hero_card_id;
  if p_data ? 'heroCardId' then
    if v_room.status <> 'drafting' or v_player.is_locked then return 409; end if;
    v_hero := p_data ->> 'heroCardId';
    if exists (
      select 1 from public.session_participants
      where session_id = v_room.id and id <> p_seat and is_locked and hero_card_id = v_hero
    ) then return 409; end if;
  end if;
  if p_data ->> 'deckId' is not null then
    select * into v_deck from public.decks where id = p_data ->> 'deckId';
    if not found then return 404; end if;
    if v_deck.user_id <> p_actor then return 403; end if;
    if v_deck.hero_card_id is distinct from v_hero then return 400; end if;
    if exists (
      select 1 from public.session_participants
      where session_id = v_room.id and id <> p_seat and deck_id = v_deck.id
    ) then return 409; end if;
  end if;
  update public.session_participants set
    hero_card_id = v_hero,
    aspects = case when p_data ? 'heroCardId' then
      array(select jsonb_array_elements_text(p_data -> 'aspects'))::public."Aspect"[] else aspects end,
    is_locked = is_locked or (p_data ? 'heroCardId' and p_data @> '{"isLocked":true}'),
    deck_id = case when p_data ? 'deckId' then p_data ->> 'deckId'
                   when v_hero is distinct from hero_card_id then null else deck_id end
  where id = p_seat;
  return 200;
end
$$;

create function public.mc_session_seat(
  p_code text, p_revision jsonb, p_actor text, p_action text, p_seat text default null, p_data jsonb default '{}'
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  v_room public.sessions := public.mc_session_lock(p_code, p_revision);
  v_player public.session_participants;
  v_copy jsonb;
begin
  if v_room.id is null or p_actor is null or
    (p_actor <> v_room.host_id and p_action not in ('reserve', 'request')) then return false; end if;
  if p_action = 'add' then
    if v_room.status not in ('draft', 'drafting') or nullif(p_data ->> 'name', '') is null or
      (select count(*) from public.session_participants where session_id = v_room.id) >= 4
      then return false; end if;
    insert into public.session_participants (session_id, user_id, managed_name)
    values (v_room.id, p_actor, p_data ->> 'name');
    return true;
  end if;
  select * into v_player from public.session_participants where session_id = v_room.id and id = p_seat;
  if not found then return false; end if;
  if p_action = 'reserve' then
    if v_player.user_id <> p_actor or v_room.status <> 'building' or not v_player.is_locked or
       not exists (select 1 from public.decks where id = v_player.deck_id and user_id = p_actor)
      then return false; end if;
    update public.session_participants set reserved = array(select jsonb_array_elements_text(p_data -> 'reserved'))
    where id = p_seat;
    return true;
  end if;
  if v_player.managed_name is null or v_player.user_id <> v_room.host_id then return false; end if;
  if p_action = 'remove' and v_room.status in ('draft', 'drafting') then
    delete from public.session_participants where id = p_seat;
    return true;
  end if;
  if v_room.status <> 'building' or not v_player.is_locked or v_player.hero_card_id is null or
     not exists (select 1 from public.decks where id = v_player.deck_id and user_id = v_room.host_id)
    then return false; end if;
  if p_action = 'request' then
    if v_player.requested_by_id is not null or exists (
      select 1 from public.session_participants
      where session_id = v_room.id and (user_id = p_actor or requested_by_id = p_actor)
    ) then return false; end if;
    update public.session_participants set requested_by_id = p_actor where id = p_seat;
    return true;
  end if;
  if v_player.requested_by_id is null or exists (
    select 1 from public.session_participants where session_id = v_room.id and user_id = v_player.requested_by_id
  ) then return false; end if;
  if p_action = 'decline' then
    update public.session_participants set requested_by_id = null where id = p_seat;
  elsif p_action = 'approve' then
    -- Copy only the normalized main deck. The host retains the original and all private fields.
    v_copy := public.mc_save_deck(v_player.requested_by_id, jsonb_build_object(
      'name', p_data ->> 'name', 'cards', p_data -> 'cards', 'heroCardId', v_player.hero_card_id,
      'aspects', v_player.aspects, 'isPublic', false, 'sideboard', '[]'::jsonb
    ));
    if v_copy is null then return false; end if;
    update public.session_participants set user_id = requested_by_id, requested_by_id = null,
      managed_name = null, deck_id = v_copy ->> 'id' where id = p_seat;
  else
    return false;
  end if;
  return true;
end
$$;

create function public.mc_session_save(
  p_code text, p_revision jsonb, p_actor text, p_seat text, p_mode text, p_data jsonb
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  v_room public.sessions := public.mc_session_lock(p_code, p_revision);
  v_player public.session_participants;
  v_saved jsonb;
  v_hero text := p_data ->> 'heroCardId';
  v_version timestamptz;
begin
  if v_room.id is null or v_room.status <> 'building' or p_mode is null or
    p_mode not in ('save', 'copy', 'switch', 'replace') then return null; end if;
  select * into v_player from public.session_participants
  where session_id = v_room.id and id = p_seat and user_id = p_actor and is_locked
    and hero_card_id is not null and (managed_name is null or p_actor = v_room.host_id);
  if not found then return null; end if;
  if p_mode = 'replace' then
    if v_player.deck_id is null then return null; end if;
    v_hero := v_player.hero_card_id;
  end if;
  if v_hero is null or (p_mode = 'save' and v_hero <> v_player.hero_card_id) or exists (
    select 1 from public.session_participants
    where session_id = v_room.id and id <> p_seat and is_locked and hero_card_id = v_hero
  ) then return null; end if;
  if p_mode = 'copy' or v_player.deck_id is null then
    v_saved := public.mc_save_deck(p_actor, p_data || '{"isPublic":false}'::jsonb);
  else
    select updated_at at time zone 'UTC' into v_version from public.decks
    where id = v_player.deck_id and user_id = p_actor;
    if not found then return null; end if;
    v_saved := public.mc_save_deck(p_actor, p_data - 'isPublic', v_player.deck_id, v_version, p_code,
      case when p_mode in ('save', 'replace') then v_hero end);
  end if;
  if v_saved is null then return null; end if;
  update public.session_participants set
    deck_id = v_saved ->> 'id', hero_card_id = v_hero,
    aspects = array(select jsonb_array_elements_text(p_data -> 'aspects'))::public."Aspect"[],
    requested_by_id = case when v_hero = hero_card_id then requested_by_id end,
    reserved = case when p_mode = 'save' then array(
      select card_id from unnest(v_player.reserved) as protected(card_id)
      where exists (select 1 from jsonb_array_elements(p_data -> 'cards') c where c ->> 'cardId' = protected.card_id)
    ) else '{}'::text[] end
  where id = p_seat;
  return v_saved;
end
$$;

revoke execute on function
  public.mc_session_revision(text), public.mc_session(text), public.mc_session_list(text),
  public.mc_session_has_result(text, text), public.mc_session_hero(text),
  public.mc_session_create(text, text, jsonb, text, jsonb), public.mc_session_join(text, text),
  public.mc_session_lock(text, jsonb, text), public.mc_session_host(text, jsonb, text, text, jsonb),
  public.mc_session_pick(text, jsonb, text, text, jsonb), public.mc_session_seat(text, jsonb, text, text, text, jsonb),
  public.mc_session_save(text, jsonb, text, text, text, jsonb)
from public, anon, authenticated;

grant execute on function
  public.mc_session_revision(text), public.mc_session(text), public.mc_session_list(text),
  public.mc_session_has_result(text, text), public.mc_session_hero(text),
  public.mc_session_create(text, text, jsonb, text, jsonb), public.mc_session_join(text, text),
  public.mc_session_lock(text, jsonb, text), public.mc_session_host(text, jsonb, text, text, jsonb),
  public.mc_session_pick(text, jsonb, text, text, jsonb), public.mc_session_seat(text, jsonb, text, text, text, jsonb),
  public.mc_session_save(text, jsonb, text, text, text, jsonb)
to service_role;
