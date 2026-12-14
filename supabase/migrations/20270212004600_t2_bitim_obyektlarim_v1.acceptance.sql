-- Qabul (migratsiyadan keyin, faqat o'qish): funksiya bor, STABLE, SECURITY DEFINER, faqat service_role, versiya izohi; F7 yordamchilari (OTORITET) mavjud.
-- Ma'lumotli sinov (sintetik PGlite): supabase/tests/ekotizim-asos-pglite.mjs.
do $$
declare v_oid oid := to_regprocedure('public.t2_bitim_obyektlarim_v1(bigint,boolean)');
begin
  if v_oid is null then raise exception 'BITIM-OBYEKTLARIM: funksiya yo''q'; end if;
  if not exists (select 1 from pg_proc where oid = v_oid and prosecdef and provolatile = 's') then raise exception 'BITIM-OBYEKTLARIM: STABLE SECURITY DEFINER emas'; end if;
  if has_function_privilege('anon', v_oid, 'execute') or has_function_privilege('authenticated', v_oid, 'execute') then raise exception 'BITIM-OBYEKTLARIM: anon/authenticated ochiq'; end if;
  if not has_function_privilege('service_role', v_oid, 'execute') then raise exception 'BITIM-OBYEKTLARIM: service_role yopiq'; end if;
  if coalesce(obj_description(v_oid, 'pg_proc'), '') !~ '^versiya: ' then raise exception 'BITIM-OBYEKTLARIM: versiya izohi yo''q'; end if;
  if to_regprocedure('public._t2_bitim_korish_v1(bigint,bigint,bigint,bigint)') is null
     or to_regprocedure('public._t2_bitim_obyektlar_v1(bigint)') is null then raise exception 'BITIM-OBYEKTLARIM: F7 bitim reestri (20270212001900) yo''q'; end if;
end $$;
