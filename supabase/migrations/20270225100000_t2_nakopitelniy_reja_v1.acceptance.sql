-- Rehearsal + acceptance in ONE transaction (psql, supabase/migrations ichidan): eski natija olinadi -> migratsiya qo'llanadi ->
-- jsonb matni solishtiriladi -> ROLLBACK. Hech narsa saqlanmaydi. Migratsiya qo'llanishidan OLDIN ishga tushiring.
-- Default: eng kichik ikkita obyekt (50..400 faol qator, zamena bor obyekt afzal). Aniq obyekt: psql -v obyekt=<id>.
begin;
set local statement_timeout = '180s';
\if :{?obyekt}
\else
  \set obyekt 0
\endif

create temp table _nak_reja on commit drop as
with o as (
  select obyekt_id from public.t2_qator where versiya_holat = 'faol' and :obyekt = 0 group by obyekt_id
  having count(*) between 50 and 400
  order by bool_or(change_type = 'REPLACEMENT') desc nulls last, count(*) desc limit 2),
ids as (select obyekt_id from o union all select :obyekt where :obyekt <> 0),
a as (select f.id from public.t2_foydalanuvchi f where f.holat = 'faol' and public.t2_platforma_superadmin(f.id) order by f.id limit 1)
select ids.obyekt_id, a.id actor_id, k.faol, (public.t2_nakopitelniy_v2(ids.obyekt_id, a.id, null, 5000, k.faol, 0) - 'generated_at')::text j
  from ids, a, (values (true), (false)) k(faol);
do $$ begin
  if not exists (select 1 from _nak_reja) then raise exception 'no object / actor for acceptance (not skipped)'; end if;
end $$;

\ir 20270225100000_t2_nakopitelniy_reja_v1.sql

do $$
declare r record; v_new text; v_t timestamptz;
begin
  if has_function_privilege('anon','public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)','execute')
     or has_function_privilege('authenticated','public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)','execute')
     or not has_function_privilege('service_role','public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)','execute') then
    raise exception 'Nakopitelniy grants';
  end if;
  if exists (select 1 from pg_proc where oid = 'public.t2_nakopitelniy_v2(bigint,bigint,date,integer,boolean,integer)'::regprocedure
              and (provolatile <> 's' or not prosecdef)) then raise exception 'Nakopitelniy stable/definer'; end if;
  for r in select * from _nak_reja order by obyekt_id, faol loop
    v_t := clock_timestamp();
    v_new := (public.t2_nakopitelniy_v2(r.obyekt_id, r.actor_id, null, 5000, r.faol, 0) - 'generated_at')::text;
    if v_new is distinct from r.j then raise exception 'natija o''zgardi: obyekt %, faqat_faol %', r.obyekt_id, r.faol; end if;
    raise notice 'obyekt % faqat_faol %: bir xil, yangi % ms', r.obyekt_id, r.faol, round(extract(epoch from clock_timestamp() - v_t) * 1000);
  end loop;
end $$;
rollback;
