-- server/supabase.sql — Enchantia v21 : Pont Zone 5 (Douane, Île PvP, Château du Trône).
create table if not exists players (
  apple_sub text primary key,
  passport bigint not null,
  level int not null check (level between 1 and 255),
  in_zone5 boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists throne (
  id int primary key default 1 check (id = 1),
  owner text references players(apple_sub) on delete set null,
  side text not null default 'vacant' check (side in ('angelic', 'demonic', 'vacant')),
  archon_hp int not null default 1400,
  lock_until timestamptz,
  v bigint not null default 0
);
insert into throne (id) values (1) on conflict do nothing;

create table if not exists duels (
  id bigserial primary key,
  challenger text not null references players(apple_sub) on delete cascade,
  started_at timestamptz not null default now(),
  result text check (result in ('win', 'loss', 'timeout'))
);

alter table players enable row level security;
alter table throne enable row level security;
alter table duels enable row level security;
create policy throne_read on throne for select using (true);
-- Écritures uniquement via la clé service du Worker Cloudflare (aucune policy d'écriture publique).

-- ThroneDuelLock 15 min, optimiste par version.
create or replace function start_duel(p_sub text, p_v bigint) returns throne language plpgsql security definer as $$
declare t throne;
begin
  select * into t from throne where id = 1 for update;
  if t.v <> p_v then raise exception 'stale'; end if;
  if t.lock_until is not null and t.lock_until > now() then raise exception 'locked'; end if;
  update throne set lock_until = now() + interval '15 minutes', v = v + 1 where id = 1 returning * into t;
  insert into duels (challenger) values (p_sub);
  return t;
end $$;

-- Suppression de compte (Apple 4.8 / 5.1.1(v)).
create or replace function delete_account(p_sub text) returns void language sql security definer as $$
  update throne set owner = null, side = 'vacant' where owner = p_sub;
  delete from players where apple_sub = p_sub;
$$;
