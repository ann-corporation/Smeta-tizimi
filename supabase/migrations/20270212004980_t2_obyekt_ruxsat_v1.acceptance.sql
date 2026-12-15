-- Acceptance: obyekt ruxsat/TSh reestri (20270212004980). Faqat migratsiya qo'llangandan keyin, BITTA tranzaksiya, ROLLBACK (jonli ma'lumotga iz qolmaydi).
-- Oddiy SQL va DO bloklari (psql o'zgaruvchisiz). Ma'lumotli to'liq sinov: supabase/tests/obyekt-ruxsat-pglite.mjs.
begin;

do $$
declare t text; v_k bigint; v_o bigint; v_a bigint; r jsonb; v_id bigint; n int;
begin
  if to_regclass('public.t2_obyekt_ruxsat') is null then raise exception 'ACCEPT: jadval yo''q'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_obyekt_ruxsat'::regclass) then raise exception 'ACCEPT: RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_obyekt_ruxsat', 'select') or has_table_privilege('authenticated', 'public.t2_obyekt_ruxsat', 'select') then
    raise exception 'ACCEPT: jadval anon/authenticated ga ochiq'; end if;
  foreach t in array array[
    't2_obyekt_ruxsat_saqla_v1(bigint,bigint,bigint,bigint,text,text,text,date,date,text,bigint,bigint,text,uuid)',
    't2_obyekt_ruxsat_royxat_v1(bigint,bigint,bigint,integer)', 't2_obyekt_ruxsat_eslatma_v1()'] loop
    if to_regprocedure('public.' || t) is null then raise exception 'ACCEPT: % yo''q', t; end if;
    if has_function_privilege('authenticated', 'public.' || t, 'execute') or has_function_privilege('anon', 'public.' || t, 'execute') then
      raise exception 'ACCEPT: anon/authenticated % ni chaqira oladi', t; end if;
    if not has_function_privilege('service_role', 'public.' || t, 'execute') then raise exception 'ACCEPT: service_role % ni chaqira olmaydi', t; end if;
    if coalesce(obj_description(to_regprocedure('public.' || t), 'pg_proc'), '') !~ '^versiya: ' then raise exception 'ACCEPT: % versiya izohi yo''q', t; end if;
  end loop;
  select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and prosecdef and proname like '%t2_obyekt_ruxsat%'
     and not exists (select 1 from unnest(proconfig) c where c like 'search_path=%');
  if n <> 0 then raise exception 'ACCEPT: search_path qo''yilmagan SECURITY DEFINER funksiya bor'; end if;

  -- Jonli bazada: bitta direktor/admin va uning obyekti bo'lsa — yozish, ro'yxat, eslatma (ROLLBACK bilan).
  select o.kompaniya_id, o.id, a.foydalanuvchi_id into v_k, v_o, v_a
    from public.t2_obyekt o join public.t2_azolik a on a.kompaniya_id = o.kompaniya_id and a.holat = 'faol' and a.rol in ('boss', 'admin')
   order by o.id limit 1;
  if v_k is not null then
    r := public.t2_obyekt_ruxsat_saqla_v1(v_a, v_k, v_o, null, 'elektr_tsh', 'Acceptance TSh', 'ACC-1', current_date, current_date + 7, 'amalda', null, null, null, gen_random_uuid());
    if not (r ->> 'ok')::boolean then raise exception 'ACCEPT: saqla: %', r; end if;
    v_id := (r ->> 'id')::bigint;
    r := public.t2_obyekt_ruxsat_royxat_v1(v_a, v_k, v_o, 50);
    if not exists (select 1 from jsonb_array_elements(r -> 'qatorlar') e where (e ->> 'id')::bigint = v_id) then raise exception 'ACCEPT: royxatda yo''q'; end if;
    r := public.t2_obyekt_ruxsat_eslatma_v1();
    if not (r ->> 'ok')::boolean then raise exception 'ACCEPT: eslatma: %', r; end if;
  end if;
end $$;

rollback;
