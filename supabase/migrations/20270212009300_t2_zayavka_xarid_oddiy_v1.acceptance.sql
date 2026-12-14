-- Acceptance: xarid oddiy yo'li (20270212009300). Faqat migratsiya qo'llangandan keyin, BITTA tranzaksiya, ROLLBACK.
-- Ishlab turgan ma'lumotga tegmaydi: sxema, RLS, grantlar, bog'liqliklar va versiya qo'riqchisi tekshiriladi;
-- funksiyalar xulqi supabase/tests/zayavka-xarid-oddiy-pglite.mjs da.
begin;

do $$
declare n int; t text;
begin
  -- Bog'liqliklar: mavjud zayavka o'tish matritsasi, sklad yozuvchisi, a'zolik/ruxsat, jurnal.
  foreach t in array array[
    't2_procurement_request_transition(bigint,bigint,integer,text,uuid,text,numeric)',
    't2_skladga_yozish(bigint,text,bigint,text,date,text,text,numeric,text,text,text,text,uuid,text,text)',
    't2_actor_kompaniya_azo_tekshir(bigint,bigint)', 't2_require_permission_v2(bigint,bigint,text)',
    't2_permission_allowed_v2(bigint,bigint,text)', 't2_audit_yoz(bigint,text,text,bigint,text,text,text)'] loop
    if to_regprocedure('public.' || t) is null then raise exception 'bog''liqlik yo''q: %', t; end if;
  end loop;
  if to_regclass('public.t2_onboarding_command_log') is null then raise exception 't2_onboarding_command_log yo''q'; end if;

  if to_regclass('public.t2_zayavka_xarid') is null then raise exception 't2_zayavka_xarid yo''q'; end if;
  select count(*) into n from pg_class where oid = 'public.t2_zayavka_xarid'::regclass and relrowsecurity;
  if n <> 1 then raise exception 't2_zayavka_xarid RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_zayavka_xarid', 'select') or has_table_privilege('authenticated', 'public.t2_zayavka_xarid', 'select') then
    raise exception 'anon/authenticated t2_zayavka_xarid ni o''qiy oladi'; end if;

  foreach t in array array[
    't2_zayavka_sorov_v1(bigint,bigint,bigint,text,numeric,text,date,text,uuid)',
    't2_zayavka_tasdiq_v1(bigint,bigint,bigint,text,text,uuid)',
    't2_zayavka_xarid_oldim_v1(bigint,bigint,bigint,numeric,numeric,numeric,text,bigint,text,text,uuid)',
    't2_zayavka_xarid_keldi_v1(bigint,bigint,bigint,numeric,text,uuid)',
    't2_zayavka_xarid_tolandi_v1(bigint,bigint,bigint,text,uuid)',
    't2_zayavka_xarid_bekor_v1(bigint,bigint,bigint,text,uuid)',
    't2_zayavka_navbatim_v1(bigint,bigint)',
    '_t2_zayavka_takror(uuid,bigint,text)', '_t2_zayavka_jurnal(uuid,bigint,text,jsonb)'] loop
    if to_regprocedure('public.' || t) is null then raise exception '% yo''q', t; end if;
    if has_function_privilege('authenticated', 'public.' || t, 'execute') or has_function_privilege('anon', 'public.' || t, 'execute') then
      raise exception 'anon/authenticated % ni chaqira oladi', t; end if;
  end loop;
  -- O'qish funksiyasi GET (/api/sb) orqali: STABLE bo'lishi shart.
  select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and proname = 't2_zayavka_navbatim_v1' and provolatile <> 's';
  if n <> 0 then raise exception 't2_zayavka_navbatim_v1 STABLE emas'; end if;
  -- SECURITY DEFINER funksiyalar qat'iy search_path bilan.
  select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and prosecdef
     and (proname like 't2_zayavka_%_v1' or proname like '_t2_zayavka_%') and proname in ('t2_zayavka_sorov_v1', 't2_zayavka_tasdiq_v1',
       't2_zayavka_xarid_oldim_v1', 't2_zayavka_xarid_keldi_v1', 't2_zayavka_xarid_tolandi_v1', 't2_zayavka_xarid_bekor_v1',
       't2_zayavka_navbatim_v1', '_t2_zayavka_takror', '_t2_zayavka_jurnal')
     and not exists (select 1 from unnest(proconfig) c where c like 'search_path=%');
  if n <> 0 then raise exception 'search_path qo''yilmagan SECURITY DEFINER funksiya bor'; end if;
  if to_regproc('public.t2_versiya_xabardorlik_audit_v1') is not null then
    select count(*) into n from public.t2_versiya_xabardorlik_audit_v1();
    if n <> 0 then raise exception 'versiya qo''riqchisi % ta yozuv qaytardi', n; end if;
  end if;
  raise notice 'xarid oddiy yo''li sxemasi -- OK';
end $$;

rollback;
