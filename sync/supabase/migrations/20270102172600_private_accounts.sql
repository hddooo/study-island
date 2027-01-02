-- Application identities are separate from Supabase Auth. Never manufacture
-- verified addresses, reset existing passwords or reassign a progress UUID.
do $$
begin
  if exists (select 1 from si_gate.members) or exists (select 1 from si_gate.applications)
    or exists (select 1 from si_gate.tickets) or exists (select 1 from si_sync.heads) then
    raise exception 'An account or history needs an explicit transition';
  end if;
end $$;
create table si_gate.accounts (
  uid uuid primary key default gen_random_uuid(),
  handle text not null unique check(handle ~ '^[a-z][a-z0-9_]{2,23}$'),
  requested timestamptz not null default clock_timestamp(),
  state text not null default 'pending' check(state in ('pending','approved','rejected')),
  verifier text,
  check ((handle='admin' and verifier is null and state='approved') or
         (handle<>'admin' and verifier is not null and verifier ~ '^[a-f0-9]{32}:[a-f0-9]{64}$'))
);
-- The reserved account's verifier exists only in the owner's Render service.
insert into si_gate.accounts(handle,state) values('admin','approved');
create index accounts_pending on si_gate.accounts(requested) where state='pending';
create table si_gate.web_sessions (
  digest bytea primary key check(octet_length(digest)=32),
  uid uuid not null references si_gate.accounts(uid),
  expires timestamptz not null
);
create index web_sessions_uid on si_gate.web_sessions(uid);
create index web_sessions_expiry on si_gate.web_sessions(expires);
create table si_gate.presented (
  digest bytea primary key check(octet_length(digest)=32),
  expires timestamptz not null default (clock_timestamp()+interval '5 minutes')
);
create index presented_expiry on si_gate.presented(expires);

revoke all on si_gate.accounts,si_gate.web_sessions,si_gate.presented from public,anon,authenticated;
grant select,insert(handle,verifier),update(state) on si_gate.accounts to si_gate_api;
grant select,insert,delete on si_gate.web_sessions,si_gate.presented to si_gate_api;
alter table si_gate.accounts enable row level security;
create policy account_read on si_gate.accounts for select to si_gate_api using(true);
create policy request_only on si_gate.accounts for insert to si_gate_api
  with check(handle<>'admin' and state='pending' and verifier is not null);
create policy review_only on si_gate.accounts for update to si_gate_api
  using(handle<>'admin' and state='pending') with check(handle<>'admin' and state in ('approved','rejected'));
alter table si_gate.web_sessions enable row level security;
create policy gate_session on si_gate.web_sessions for all to si_gate_api using(true) with check(true);
alter table si_gate.presented enable row level security;
create policy gate_presentation on si_gate.presented for all to si_gate_api using(true) with check(true);
