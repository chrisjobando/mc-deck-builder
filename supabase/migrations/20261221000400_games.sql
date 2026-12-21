create function public.mc_campaign_create(p_owner text, p_plan jsonb)
returns jsonb language sql security invoker set search_path = '' as $$
  insert into public.campaigns (owner_id, name, pack_code, scenarios)
  values (p_owner, p_plan ->> 'name', p_plan ->> 'packCode',
          array(select jsonb_array_elements_text(p_plan -> 'scenarios')))
  returning jsonb_build_object('id', id)
$$;

-- Take the lock before reading attempts so a waiter sees the previous writer's result.
create function public.mc_campaign_next(p_id text, p_owner text)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  route text[];
begin
  select scenarios into route from public.campaigns
  where id = p_id and owner_id = p_owner for update;
  if not found then return null; end if;
  return (
    select code from unnest(route) with ordinality as step(code, pos)
    where not exists (
      select 1 from public.games
      where campaign_id = p_id and recorder_id = p_owner and won and villain_set_code = code
    )
    order by pos limit 1
  );
end
$$;

create function public.mc_campaigns(p_owner text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id, 'name', c.name, 'packCode', c.pack_code, 'scenarios', c.scenarios,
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

create function public.mc_campaign_index(p_owner text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('campaigns', public.mc_campaigns(p_owner),
    'sets', coalesce(jsonb_agg(public.mc_row(to_jsonb(v)) order by v.set_name, v.set_code), '[]'))
  from (
    select distinct on (set_code) set_code, set_name, set_type, pack_name
    from public.encounter_cards
    where hero_id is null and set_type = 'villain' and set_name <> ''
    order by set_code, set_name, id
  ) v
$$;

create function public.mc_game_timestamp(p_time timestamp)
returns text language sql stable strict security invoker set search_path = '' as $$
  select to_char(p_time, 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')
$$;

create function public.mc_game_options(p_owner text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'decks', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'heroCardId', hero_card_id, 'aspects', aspects,
        'version', public.mc_game_timestamp(updated_at)
      ) order by updated_at desc, id)
      from public.decks where user_id = p_owner
    ), '[]'),
    'sessions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'code', s.invite_code, 'campaignId', s.campaign_id, 'name', s.name,
        'villainSetCode', s.villain_set_code, 'modularSetCodes', s.modular_set_codes,
        'version', public.mc_game_timestamp(s.updated_at) || coalesce(roster.versions, ''),
        'players', coalesce(roster.players, '[]')
      ) order by s.updated_at desc, s.id)
      from public.sessions s
      cross join lateral (
        select jsonb_agg(jsonb_build_object(
          'heroCardId', coalesce(p.hero_card_id, ''), 'aspects', p.aspects
        ) order by p.joined_at, p.id) as players,
        string_agg('|' || coalesce(public.mc_game_timestamp(d.updated_at), ''), ''
                   order by p.joined_at, p.id) as versions
        from public.session_participants p
        left join public.decks d on d.id = p.deck_id
        where p.session_id = s.id
      ) roster
      where s.host_id = p_owner and s.status = 'completed'
        and not exists (select 1 from public.games where session_id = s.id)
    ), '[]')
  )
$$;

create function public.mc_game_stats(p_wins bigint, p_total bigint)
returns jsonb language sql immutable security invoker set search_path = '' as $$
  select jsonb_build_object('wins', p_wins, 'losses', p_total - p_wins,
                            'rate', round(100.0 * p_wins / nullif(p_total, 0)))
$$;

-- One snapshot for progress, filtered totals, facet choices and page membership.
-- Only the 20 visible rows need notes, shared player information or module names.
create function public.mc_game_history(
  p_owner text, p_campaign text, p_session text, p_cursor text, p_filters jsonb
) returns jsonb language sql stable security invoker set search_path = '' as $$
  with campaign as (
    select id, name, pack_code, scenarios from public.campaigns
    where id = p_campaign and owner_id = p_owner
  ), first_seats as (
    select distinct on (game_id) game_id, seat, hero_card_id, hero_name, deck_id, deck_name
    from public.game_players where user_id = p_owner order by game_id, seat
  ), facts as (
    select g.id, g.session_id, g.won, g.villain_set_code, g.villain_name, p.seat,
           p.hero_name, p.deck_name,
           row_number() over (order by g.played_on desc, g.created_at desc, g.id desc) as seq,
           jsonb_build_object(
             'Hero', p.hero_card_id, 'Deck', p.deck_id, 'Villain', g.villain_set_code,
             'Difficulty', case when g.expert then 'expert' else 'standard' end,
             'Month', to_char(g.played_on, 'YYYY-MM')
           ) as keys
    from public.games g join first_seats p on p.game_id = g.id
    where p_campaign is null or (g.campaign_id = (select id from campaign) and g.recorder_id = p_owner)
  ), scoped as (
    select *, keys @> p_filters as included from facts
  ), matched as (
    select id, session_id, seat, won, row_number() over (order by seq) - 1 as pos
    from scoped where included
  ), anchor as (
    -- A cursor names the first row; a session link names any row in a page.
    select coalesce((
      select case when p_cursor is not null then pos else pos / 20 * 20 end
      from matched where case when p_cursor is not null then id = p_cursor
        else session_id = (select id from public.sessions where invite_code = p_session) end
    ), 0) as start_at
  ), page as (
    select g.*, m.pos, m.seat as my_seat
    from anchor a join matched m on m.pos >= a.start_at and m.pos < a.start_at + 20
    join public.games g on g.id = m.id
  ), facets as (
    -- Retain unselected choices with zero totals and use the newest recorded label.
    select k.key, k.value, min(f.seq) as first_seen,
           (array_agg(case k.key
             when 'Hero' then f.hero_name when 'Deck' then coalesce(f.deck_name, 'Saved deck')
             when 'Villain' then f.villain_name when 'Difficulty' then initcap(k.value)
             else k.value end order by f.seq))[1] as label,
           count(*) filter (where included and won) as wins,
           count(*) filter (where included and not won) as losses
    from scoped f cross join lateral jsonb_each_text(f.keys) k
    where k.value <> '' group by k.key, k.value
  ), groups as (
    select key, jsonb_agg(jsonb_build_object('id', value, 'label', label, 'wins', wins, 'losses', losses)
                          order by first_seen) as entries
    from facets group by key
  ), steps as (
    select code, pos, count(f.id) as total, count(f.id) filter (where f.won) as wins
    from campaign c cross join lateral unnest(c.scenarios) with ordinality as step(code, pos)
    left join facts f on f.villain_set_code = code group by code, pos
  ), names as (
    select set_code, min(set_name) as label from public.encounter_cards
    where hero_id is null and set_name is not null and set_name <> ''
      and set_code in (select unnest(modular_set_codes) from page union select code from steps)
    group by set_code
  )
  select jsonb_build_object(
    'campaign', (
      select public.mc_row(to_jsonb(c)) || jsonb_build_object(
        'next', (select code from steps where wins = 0 order by pos limit 1),
        'steps', coalesce((
          select jsonb_agg(public.mc_game_stats(wins, total) ||
            jsonb_build_object('id', code, 'label', coalesce(label, code)) order by pos)
          from steps left join names on set_code = code
        ), '[]')
      ) || (select public.mc_game_stats(count(*) filter (where won), count(*)) from facts)
      from campaign c
    ),
    'names', coalesce((select jsonb_object_agg(set_code, label) from names), '{}'),
    'groups', coalesce((select jsonb_object_agg(key, entries) from groups), '{}'),
    'totals', (select public.mc_game_stats(count(*) filter (where won), count(*)) from matched),
    'start', start_at,
    'nextCursor', (select id from matched where pos = start_at + 20),
    'previousCursor', (select id from matched where start_at > 0 and pos = greatest(start_at - 20, 0)),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', g.id, 'playedOn', g.played_on, 'won', g.won, 'expert', g.expert,
        'villainName', g.villain_name, 'villainSetCode', g.villain_set_code,
        'modularSetCodes', g.modular_set_codes, 'notes', g.notes, 'sessionName', g.session_name,
        'sessionCode', s.invite_code, 'canRemove', g.recorder_id = p_owner,
        'campaignId', c.id, 'campaignName', c.name,
        'players', (
          select jsonb_agg(jsonb_build_object(
            'heroName', p.hero_name, 'heroCardId', p.hero_card_id, 'aspects', p.aspects,
            'deckName', p.deck_name, 'deckId', case when p.user_id = p_owner then p.deck_id end,
            'mine', p.seat = g.my_seat
          ) order by p.seat)
          from public.game_players p where p.game_id = g.id
        )
      ) order by g.pos)
      from page g left join public.sessions s on s.id = g.session_id
      left join public.campaigns c on c.id = g.campaign_id and c.owner_id = p_owner and g.recorder_id = p_owner
    ), '[]')
  )
  from anchor where p_campaign is null or exists (select 1 from campaign)
$$;

create function public.mc_game_snapshot(p_id text, p_owner text, p_hero text)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object('cards', cards) from public.game_players
  where game_id = p_id and user_id = p_owner and (p_hero is null or hero_card_id = p_hero)
  order by seat limit 1
$$;

-- The server builds snapshots from the card catalog. Recheck the inputs to those
-- snapshots under the same locks as roster writes before inserting any rows.
create function public.mc_game_record(p_owner text, p_game jsonb, p_players jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  room public.sessions;
  player public.session_participants;
  chosen public.decks;
  pick jsonb;
  i integer := 0;
  revision text;
  campaign text := p_game ->> 'campaignId';
  run_id text;
  scenario text;
  result_id text;
begin
  if jsonb_array_length(p_players) not between 1 and 4 then
    return jsonb_build_object('error', 'session_changed');
  end if;
  if p_game ->> 'sessionId' is not null then
    select * into room from public.sessions where id = p_game ->> 'sessionId' for update;
    if not found then return jsonb_build_object('error', 'session_missing'); end if;
    if room.host_id is distinct from p_owner then return jsonb_build_object('error', 'forbidden'); end if;
    perform 1 from public.session_participants where session_id = room.id order by id for update;
    if room.status <> 'completed' or not exists (
      select 1 from public.session_participants where session_id = room.id and user_id = p_owner
    ) then return jsonb_build_object('error', 'session_changed'); end if;
    perform 1 from public.decks where id in (
      select deck_id from public.session_participants where session_id = room.id
    ) order by id for share;
    revision := public.mc_game_timestamp(room.updated_at);
    for player in select * from public.session_participants
                  where session_id = room.id order by joined_at, id loop
      pick := p_players -> i;
      if not player.is_locked or player.deck_id is null or pick is null
         or player.user_id is distinct from pick ->> 'userId'
         or player.deck_id is distinct from pick ->> 'deckId'
         or player.hero_card_id is distinct from pick ->> 'heroCardId'
         or to_jsonb(player.aspects) is distinct from pick -> 'aspects' then
        return jsonb_build_object('error', 'session_changed');
      end if;
      select * into chosen from public.decks where id = player.deck_id and user_id = player.user_id
        and hero_card_id = player.hero_card_id and aspects @> player.aspects
        and cardinality(aspects) = cardinality(player.aspects);
      if not found then return jsonb_build_object('error', 'session_changed'); end if;
      revision := revision || '|' || public.mc_game_timestamp(chosen.updated_at);
      i := i + 1;
    end loop;
    if i <> jsonb_array_length(p_players) or revision is distinct from p_game ->> 'version' then
      return jsonb_build_object('error', 'session_changed');
    end if;
    if room.campaign_id is not null and campaign <> room.campaign_id then
      return jsonb_build_object('error', 'campaign_wrong');
    end if;
  else
    -- Manual co-players never acquire a user association or a saved deck.
    if p_players #>> '{0,userId}' is distinct from p_owner or exists (
      select 1 from jsonb_array_elements(p_players) with ordinality as el(row_data, pos)
      where pos > 1 and (row_data ->> 'userId' is not null or row_data ->> 'deckId' is not null)
    ) then return jsonb_build_object('error', 'forbidden'); end if;
    pick := p_players -> 0;
    if pick ->> 'deckId' is not null then
      select * into chosen from public.decks where id = pick ->> 'deckId' and user_id = p_owner for share;
      if not found then return jsonb_build_object('error', 'deck_missing'); end if;
      if public.mc_game_timestamp(chosen.updated_at) is distinct from p_game ->> 'version'
         or chosen.hero_card_id is distinct from pick ->> 'heroCardId'
         or to_jsonb(chosen.aspects) is distinct from pick -> 'aspects' then
        return jsonb_build_object('error', 'deck_changed');
      end if;
    end if;
  end if;

  run_id := coalesce(room.campaign_id, campaign);
  if run_id is not null then
    scenario := public.mc_campaign_next(run_id, p_owner);
    if scenario is null and not exists (
      select 1 from public.campaigns where id = run_id and owner_id = p_owner
    ) then return jsonb_build_object('error', 'campaign_missing'); end if;
    -- An older session may be logged separately only after the campaign moves on.
    if (campaign is not null and (
          scenario is distinct from p_game ->> 'villainSetCode'
          or (room.villain_set_code is not null and room.villain_set_code is distinct from scenario)
        )) or (campaign is null and scenario is not distinct from room.villain_set_code) then
      return jsonb_build_object('error', 'campaign_changed');
    end if;
  end if;

  insert into public.games (
    recorder_id, campaign_id, session_id, session_name, played_on, won, expert,
    villain_set_code, villain_name, modular_set_codes, notes
  ) values (
    p_owner, campaign, room.id, room.name, (p_game ->> 'playedOn')::date,
    (p_game ->> 'won')::boolean, (p_game ->> 'expert')::boolean,
    p_game ->> 'villainSetCode', p_game ->> 'villainName',
    array(select jsonb_array_elements_text(p_game -> 'modularSetCodes')), p_game ->> 'notes'
  ) on conflict (session_id) do nothing returning id into result_id;
  if not found then return jsonb_build_object('error', 'duplicate'); end if;

  insert into public.game_players (
    game_id, seat, user_id, hero_card_id, hero_name, aspects, deck_id, deck_name, cards
  )
  select result_id, pos - 1, row_data ->> 'userId', row_data ->> 'heroCardId', row_data ->> 'heroName',
         array(select jsonb_array_elements_text(row_data -> 'aspects'))::public."Aspect"[],
         d.id, d.name, case when d.id is null then '[]'::jsonb else row_data -> 'cards' end
  from jsonb_array_elements(p_players) with ordinality as el(row_data, pos)
  left join public.decks d on d.id = row_data ->> 'deckId' and d.user_id = row_data ->> 'userId';
  return jsonb_build_object('id', result_id);
end
$$;

create function public.mc_game_delete(p_id text, p_owner text)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  attempt public.games;
  route text[];
begin
  select * into attempt from public.games where id = p_id and recorder_id = p_owner;
  if not found then return jsonb_build_object('status', 404); end if;
  if attempt.campaign_id is not null then
    select scenarios into route from public.campaigns
    where id = attempt.campaign_id and owner_id = p_owner for update;
    if not found or not exists (
      select 1 from public.games where id = p_id and recorder_id = p_owner
    ) then return jsonb_build_object('status', 404); end if;
    if attempt.won and exists (
      select 1 from public.games where campaign_id = attempt.campaign_id
        and array_position(route, villain_set_code) > coalesce(array_position(route, attempt.villain_set_code), 0)
    ) then return jsonb_build_object('status', 409); end if;
  end if;
  delete from public.games where id = p_id and recorder_id = p_owner;
  return jsonb_build_object('status', case when found then 204 else 404 end);
end
$$;

revoke execute on function
  public.mc_campaign_create(text,jsonb), public.mc_campaign_index(text),
  public.mc_campaign_next(text,text), public.mc_campaigns(text),
  public.mc_game_timestamp(timestamp), public.mc_game_options(text), public.mc_game_stats(bigint,bigint),
  public.mc_game_history(text,text,text,text,jsonb), public.mc_game_snapshot(text,text,text),
  public.mc_game_record(text,jsonb,jsonb), public.mc_game_delete(text,text)
from public, anon, authenticated;
grant execute on function
  public.mc_campaign_create(text,jsonb), public.mc_campaign_index(text),
  public.mc_campaign_next(text,text), public.mc_campaigns(text),
  public.mc_game_timestamp(timestamp), public.mc_game_options(text), public.mc_game_stats(bigint,bigint),
  public.mc_game_history(text,text,text,text,jsonb), public.mc_game_snapshot(text,text,text),
  public.mc_game_record(text,jsonb,jsonb), public.mc_game_delete(text,text)
to service_role;
