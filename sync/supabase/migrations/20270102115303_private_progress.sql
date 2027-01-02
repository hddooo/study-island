-- No public-schema objects, no Data API exposure, no credentials.
-- A separate restricted login must be granted this NOLOGIN role out of band.
create role si_sync_writer nologin nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
create schema si_sync;
revoke all on schema si_sync from public, anon, authenticated;
grant usage on schema si_sync to si_sync_writer;

create table si_sync.heads (
  owner_id uuid primary key,
  revision bigint not null default 0 check (revision >= 0 and revision <= 9007199254740991)
);
create table si_sync.op (
  owner_id uuid not null references si_sync.heads(owner_id),
  seq bigint not null check (seq > 0),
  id uuid not null,
  box bytea not null check (octet_length(box) between 29 and 8192),
  primary key (owner_id,seq),
  unique (owner_id,id)
);
create table si_sync.nonce (
  owner_id uuid not null,
  nonce uuid not null,
  expires timestamptz not null default (clock_timestamp() + interval '5 minutes'),
  primary key (owner_id,nonce)
);
create index nonce_expiry on si_sync.nonce(owner_id,expires);

revoke all on all tables in schema si_sync from public, anon, authenticated;
grant select,insert on si_sync.op to si_sync_writer;
grant select,insert,update(revision) on si_sync.heads to si_sync_writer;
grant select,insert,delete on si_sync.nonce to si_sync_writer;

-- The server sets this parameter transaction-locally only after verification.
-- No browser / PostgREST role has privileges on this schema.
do $$
declare t text;
begin
  foreach t in array array['heads','op','nonce'] loop
    execute format('alter table si_sync.%I enable row level security', t);
    execute format('alter table si_sync.%I force row level security', t);
    execute format($policy$
      create policy owner_only on si_sync.%I for all to si_sync_writer
        using (owner_id = (select nullif(current_setting('si.owner_id',true),'')::uuid))
        with check (owner_id = (select nullif(current_setting('si.owner_id',true),'')::uuid))
    $policy$, t);
  end loop;
end $$;
