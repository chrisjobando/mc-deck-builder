-- Preserve the legacy text IDs and all their foreign keys. Operators can prelink
-- reviewed pairs; deleting an Auth identity must not make its profile claimable.
create table public.user_auth_links (
  user_id text primary key references public.users(id) on delete cascade,
  auth_user_id uuid not null unique references auth.users(id) on delete restrict
);
alter table public.user_auth_links enable row level security;
revoke all on public.user_auth_links from public, anon, authenticated;
grant select, insert on public.user_auth_links to service_role;

-- Only a verified OAuth callback or signup confirmation can supply p_email.
-- Password sign-ins and ordinary requests use only the verified Auth UUID.
create function public.mc_resolve_account(
  p_auth_user_id uuid, p_email text, p_name text, p_image text
) returns jsonb
language plpgsql security invoker set search_path = ''
as $$
declare
  account public.users%rowtype;
  normalized text := nullif(lower(btrim(p_email)), '');
begin
  if p_auth_user_id is null then return null; end if;
  if normalized is not null then
    -- Serialize first sign-ins, including two simultaneous providers and retries.
    perform pg_advisory_xact_lock(hashtextextended('auth:' || p_auth_user_id::text, 0));
  end if;

  select u.* into account
    from public.user_auth_links l join public.users u on u.id = l.user_id
    where l.auth_user_id = p_auth_user_id;
  if not found then
    if normalized is null then return null; end if;
    perform pg_advisory_xact_lock(hashtextextended('email:' || normalized, 0));

    -- The old unique index is case-sensitive. Never choose between matches.
    begin
      select * into strict account from public.users
        where lower(btrim(email)) = normalized for update;
    exception
      when too_many_rows then return null;
      when no_data_found then
        insert into public.users (email, name, image)
          values (normalized, p_name, p_image) returning * into account;
    end;
    if account.is_admin or exists (
      select 1 from public.user_auth_links where user_id = account.id
    ) then return null; end if;

    insert into public.user_auth_links (user_id, auth_user_id)
      values (account.id, p_auth_user_id);
  end if;

  return jsonb_build_object(
    'id', account.id, 'email', account.email, 'name', account.name, 'image', account.image,
    'isAdmin', account.is_admin, 'collectionTracking', account.collection_tracking,
    'ownedPacks', coalesce(account."ownedPacks", array[]::text[])
  );
end;
$$;

create function public.mc_update_profile(p_user_id text, p_profile jsonb)
returns jsonb language sql security invoker set search_path = ''
as $$
  update public.users
    set name = p_profile->>'name',
        image = case when p_profile ? 'image' then p_profile->>'image' else image end
    where id = p_user_id
    returning jsonb_build_object('name', name, 'image', image);
$$;

create function public.mc_update_collection(p_user_id text, p_collection jsonb)
returns jsonb language sql security invoker set search_path = ''
as $$
  update public.users
    set "ownedPacks" = array(select jsonb_array_elements_text(p_collection->'ownedPacks')),
        collection_tracking = coalesce((p_collection->>'collectionTracking')::boolean, collection_tracking)
    where id = p_user_id
    returning jsonb_build_object('ownedPacks', "ownedPacks", 'collectionTracking', collection_tracking);
$$;

revoke all on function public.mc_resolve_account(uuid, text, text, text),
  public.mc_update_profile(text, jsonb), public.mc_update_collection(text, jsonb)
  from public, anon, authenticated;
grant execute on function public.mc_resolve_account(uuid, text, text, text),
  public.mc_update_profile(text, jsonb), public.mc_update_collection(text, jsonb)
  to service_role;
