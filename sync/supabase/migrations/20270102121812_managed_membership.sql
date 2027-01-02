-- Only a new, dedicated Supabase project may use this migration.
create role si_gate_api nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create schema si_gate;
revoke all on schema si_gate from public,anon,authenticated;
grant usage on schema si_gate to si_gate_api;

-- Applications notify the administrator even when the provider cannot
-- deliver mail. No password, credential or clear email goes in this queue.
create table si_gate.applications(
  uid uuid primary key default gen_random_uuid(),
  handle text not null unique check(handle ~ '^[a-z][a-z0-9_]{2,23}$' and handle<>'admin'),
  email_hash bytea not null unique check(octet_length(email_hash)=32),
  requested timestamptz not null default clock_timestamp(),
  state text not null default 'pending' check(state in ('pending','approved','rejected'))
);
create index applications_queue on si_gate.applications(state,requested);
create table si_gate.tickets(
  handle text primary key check (handle ~ '^[a-z][a-z0-9_]{2,23}$'),
  email_hash bytea not null unique check(octet_length(email_hash)=32),
  digest bytea not null unique check(octet_length(digest)=32),
  expires timestamptz not null default (clock_timestamp()+interval '15 minutes')
);
create table si_gate.members(
  uid uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique check(handle ~ '^[a-z][a-z0-9_]{2,23}$'),
  state text not null default 'setup' check(state in ('setup','pending','approved','rejected')),
  requested timestamptz not null default clock_timestamp(),
  check(handle <> 'admin' or state in ('setup','approved'))
);
create index members_queue on si_gate.members(state,requested);
create table si_gate.sessions(
  digest bytea primary key check(octet_length(digest)=32),
  uid uuid not null references si_gate.members(uid) on delete cascade,
  expires timestamptz not null
);
create index sessions_uid on si_gate.sessions(uid);
create index sessions_expiry on si_gate.sessions(expires);
create table si_gate.limits(
  bucket bytea primary key,
  hits integer not null default 1,
  expires timestamptz not null
);
create index limits_expiry on si_gate.limits(expires);

-- The only role that manages this private directory is the API role.
-- A separate, local role is used for all personal event queries.
revoke all on all tables in schema si_gate from public,anon,authenticated;
grant select,insert,update(state) on si_gate.applications to si_gate_api;
grant select,insert,delete on si_gate.tickets,si_gate.sessions to si_gate_api;
grant select,insert,update,delete on si_gate.limits to si_gate_api;
grant select,update(state,requested) on si_gate.members to si_gate_api;
do $$
declare t text;
begin
  foreach t in array array['applications','tickets','members','sessions','limits'] loop
    execute format('alter table si_gate.%I enable row level security', t);
    execute format('create policy internal on si_gate.%I for all to si_gate_api using (true) with check (true)', t);
  end loop;
end $$;

-- Reject direct Auth signups too. A ticket is a server-created, random,
-- single-use capability bound to a normalized address, never a metadata role.
create function si_gate.enroll() returns trigger
language plpgsql security definer set search_path = '' as $$
declare chosen text;
begin
  delete from si_gate.tickets
   where email_hash=pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.lower(new.email),'UTF8'))
     and digest=pg_catalog.sha256(pg_catalog.convert_to(new.raw_user_meta_data->>'si_ticket','UTF8'))
     and expires>pg_catalog.clock_timestamp()
  returning handle into chosen;
  if chosen is null or (chosen<>'admin' and not exists(
    select 1 from si_gate.applications where handle=chosen and state='approved'
    and email_hash=pg_catalog.sha256(pg_catalog.convert_to(pg_catalog.lower(new.email),'UTF8'))
  )) then raise exception 'Registration not authorized'; end if;
  insert into si_gate.members(uid,handle) values(new.id,chosen);
  return new;
end $$;
revoke all on function si_gate.enroll() from public,anon,authenticated;
create trigger si_enroll_verified_request after insert on auth.users
  for each row execute function si_gate.enroll();

-- Session invalidation is transactional across server instances. Changing a
-- credential never transfers the administrator handle to another identity.
create function si_gate.revoke_old_sessions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.email is distinct from new.email then raise exception 'Identity is bound'; end if;
  if old.encrypted_password is distinct from new.encrypted_password or
     old.banned_until is distinct from new.banned_until or
     old.deleted_at is distinct from new.deleted_at or
     old.email_confirmed_at is distinct from new.email_confirmed_at then
    delete from si_gate.sessions where uid=new.id;
  end if;
  return new;
end $$;
revoke all on function si_gate.revoke_old_sessions() from public,anon,authenticated;
create trigger si_revoke_old_sessions after update on auth.users
  for each row execute function si_gate.revoke_old_sessions();

-- Keep addresses in Supabase Auth. The application maps a handle without a
-- duplicate email column, export to the sync DB or metadata authorization.
create function si_gate.identity_for(candidate text)
returns table (uid uuid,handle text,state text,email text,verified boolean)
language sql stable security definer set search_path = '' as $$
  select m.uid,m.handle,m.state,u.email::text,
         u.email_confirmed_at is not null and u.deleted_at is null and
         (u.banned_until is null or u.banned_until<=pg_catalog.now())
    from si_gate.members m join auth.users u on u.id=m.uid
   where m.handle=candidate
$$;
revoke all on function si_gate.identity_for(text) from public,anon,authenticated;
grant execute on function si_gate.identity_for(text) to si_gate_api;
