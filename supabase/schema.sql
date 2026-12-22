-- Verdant Watch: optional sync backend for Supabase (or any Postgres behind PostgREST).
--
-- Run this once in the SQL editor of your own project. It creates:
--   * a private schema holding two tables that the public API cannot reach, and
--   * three functions the app calls with a vault key.
--
-- A vault is one person's tracker. Its key is a 160-bit random string made on
-- the first device and carried to the others in a pairing link. Only a hash of
-- the key is stored here, and nothing can be read or written without it.

create schema if not exists verdant;

create table if not exists verdant.vaults (
  id            uuid primary key default gen_random_uuid(),
  key_hash      text not null unique,
  created_at    timestamptz not null default now(),
  last_sync_at  timestamptz
);

create table if not exists verdant.records (
  vault_id  uuid   not null references verdant.vaults (id) on delete cascade,
  k         text   not null,           -- record key, for example "e:2026-12-22:abc12"
  v         jsonb,                     -- record value
  m         bigint not null,           -- client modification time in milliseconds; newest wins
  seq       bigint not null,           -- order the server received the write in
  primary key (vault_id, k)
);
create index if not exists records_vault_seq on verdant.records (vault_id, seq);

create sequence if not exists verdant.seq;

alter table verdant.vaults  enable row level security;
alter table verdant.records enable row level security;
revoke all on schema verdant from anon, authenticated;
revoke all on all tables in schema verdant from anon, authenticated;
revoke all on all sequences in schema verdant from anon, authenticated;

-- Creates a vault for a new key. Calling it again with the same key changes nothing.
create or replace function public.vw_create(p_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_max_vaults constant int := 50;   -- raise this if more people share your database
  v_hash  text;
  v_count int;
begin
  if p_key is null or length(p_key) < 24 or length(p_key) > 128 then
    raise exception 'VW_BAD_KEY';
  end if;
  v_hash := encode(sha256(convert_to(p_key, 'UTF8')), 'hex');
  if exists (select 1 from verdant.vaults where key_hash = v_hash) then
    return jsonb_build_object('ok', true, 'created', false);
  end if;
  select count(*) into v_count from verdant.vaults;
  if v_count >= c_max_vaults then
    raise exception 'VW_FULL';
  end if;
  insert into verdant.vaults (key_hash) values (v_hash);
  return jsonb_build_object('ok', true, 'created', true);
end
$$;

-- One round trip of sync: stores the caller's changes, then returns what changed
-- since the caller's cursor. For each key the write with the newest "m" wins.
create or replace function public.vw_sync(
  p_key     text,
  p_since   bigint default 0,
  p_changes jsonb  default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  c_page        constant int := 500;      -- rows returned per call
  c_max_changes constant int := 500;      -- rows accepted per call
  c_max_records constant int := 200000;   -- rows one vault may hold
  c_max_value   constant int := 32768;    -- bytes one value may take
  v_id     uuid;
  v_total  int;
  v_rows   jsonb;
  v_seq    bigint;
  v_n      int;
  v_latest bigint := (extract(epoch from now()) * 1000)::bigint + 86400000;
begin
  select id into v_id
  from verdant.vaults
  where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex');
  if v_id is null then
    raise exception 'VW_NO_VAULT';
  end if;

  -- One sync at a time per vault, so "seq" order is the order writes became visible.
  perform pg_advisory_xact_lock(hashtextextended(v_id::text, 0));

  if p_changes is not null and jsonb_typeof(p_changes) = 'array' and jsonb_array_length(p_changes) > 0 then
    if jsonb_array_length(p_changes) > c_max_changes then
      raise exception 'VW_TOO_MANY';
    end if;
    select count(*) into v_total from verdant.records where vault_id = v_id;
    if v_total + jsonb_array_length(p_changes) > c_max_records then
      raise exception 'VW_VAULT_FULL';
    end if;

    insert into verdant.records as r (vault_id, k, v, m, seq)
    select v_id, d.k, d.v, least(d.m, v_latest), nextval('verdant.seq')
    from (
      select distinct on (c.k) c.k, c.v, c.m
      from jsonb_to_recordset(p_changes) as c (k text, v jsonb, m bigint)
      where c.k is not null
        and length(c.k) between 3 and 200
        and c.m is not null
        and (c.v is null or pg_column_size(c.v) <= c_max_value)
      order by c.k, c.m desc
    ) d
    on conflict (vault_id, k) do update
      set v = excluded.v, m = excluded.m, seq = excluded.seq
      where excluded.m > r.m;
  end if;

  select coalesce(jsonb_agg(jsonb_build_object('k', t.k, 'v', t.v, 'm', t.m) order by t.seq), '[]'::jsonb),
         max(t.seq),
         count(*)
    into v_rows, v_seq, v_n
  from (
    select k, v, m, seq
    from verdant.records
    where vault_id = v_id and seq > coalesce(p_since, 0)
    order by seq
    limit c_page
  ) t;

  if v_n = 0 then
    v_seq := coalesce(p_since, 0);
  end if;

  update verdant.vaults
     set last_sync_at = now()
   where id = v_id and (last_sync_at is null or last_sync_at < now() - interval '1 hour');

  return jsonb_build_object('seq', v_seq, 'rows', v_rows, 'more', v_n >= c_page);
end
$$;

-- Erases a vault and everything in it. The key is the only proof of ownership.
create or replace function public.vw_delete(p_key text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_n int;
begin
  delete from verdant.vaults
  where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex');
  get diagnostics v_n = row_count;
  return jsonb_build_object('deleted', v_n > 0);
end
$$;

revoke all on function public.vw_create(text) from public;
revoke all on function public.vw_sync(text, bigint, jsonb) from public;
revoke all on function public.vw_delete(text) from public;
grant execute on function public.vw_create(text) to anon, authenticated;
grant execute on function public.vw_sync(text, bigint, jsonb) to anon, authenticated;
grant execute on function public.vw_delete(text) to anon, authenticated;
