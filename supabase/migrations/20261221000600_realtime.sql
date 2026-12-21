-- Auth cookies stay HttpOnly. The browser can receive empty invalidations on an
-- opaque room UUID, never publish or read rows. Actual data needs a member GET.
create policy mc_receive_invalidations on realtime.messages
  for select to anon
  using (
    extension = 'broadcast'
    and (select realtime.topic()) ~ '^mc-session-[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
  );
