-- Rehearsal + acceptance in ONE transaction (psql, run from supabase/migrations): old packet captured -> migration applied ->
-- compared -> ROLLBACK. No business writer; nothing is committed. versiya: faqat faol qatorlar.
-- Objects: only two SMALL ones (50..400 active rows), a zamena object preferred. Run BEFORE the migration is applied.
-- Without psql: run the three parts (capture, migration file text, assert) in that order inside one begin..rollback.
begin;
set local statement_timeout = '25s';

create temp table _paket_tez on commit drop as
with o as (
  select obyekt_id from public.t2_qator where versiya_holat = 'faol' group by obyekt_id
  having count(*) between 50 and 400
  order by bool_or(change_type = 'REPLACEMENT') desc nulls last, count(*) desc limit 2),
a as (select f.id from public.t2_foydalanuvchi f where f.holat = 'faol' and public.t2_platforma_superadmin(f.id) order by f.id limit 1)
select o.obyekt_id, a.id actor_id, public.t2_obyekt_paket_v1(o.obyekt_id, a.id)::jsonb p from o, a;
do $$ begin
  if not exists (select 1 from _paket_tez) then raise exception 'no object / actor for acceptance (not skipped)'; end if;
end $$;

\ir 20270224100000_t2_obyekt_paket_tez_v1.sql

do $$
declare r record; v_new jsonb;
begin
  if has_function_privilege('anon','public.t2_obyekt_paket_v1(bigint,bigint)','execute')
     or has_function_privilege('authenticated','public.t2_obyekt_paket_v1(bigint,bigint)','execute')
     or not has_function_privilege('service_role','public.t2_obyekt_paket_v1(bigint,bigint)','execute') then
    raise exception 'Package grants';
  end if;
  if exists (select 1 from pg_proc where oid = 'public.t2_obyekt_paket_v1(bigint,bigint)'::regprocedure
              and (provolatile <> 's' or not prosecdef)) then raise exception 'Package stable/definer'; end if;
  for r in select * from _paket_tez order by obyekt_id loop
    v_new := public.t2_obyekt_paket_v1(r.obyekt_id, r.actor_id)::jsonb;
    if v_new is distinct from r.p then raise exception 'packet changed, object %', r.obyekt_id; end if;
    raise notice 'object %: % rows identical', r.obyekt_id, v_new->>'soni';
  end loop;
end $$;
rollback;
