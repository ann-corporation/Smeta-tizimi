-- Acceptance 20270303131000: faqat migratsiya qo'llangandan keyin, BITTA tranzaksiya, ROLLBACK. Ishlab turgan ma'lumotga tegmaydi:
-- sxema, grant, search_path, STABLE va versiya qo'riqchisi. Xulqi — supabase/tests/zayavka-xarid-storno-pglite.mjs da.
begin;

do $$
declare n int; t text;
begin
  foreach t in array array['t2_zayavka_xarid_storno_v1(bigint,bigint,bigint,text,uuid)', 't2_zayavka_qator_bogla_v1(bigint,bigint,bigint,bigint,uuid)',
    't2_zayavka_zanjir_v1(bigint,bigint,bigint,bigint)', 't2_zayavka_kirimlar_v1(bigint,bigint,bigint,text)', 't2_zayavka_xarid_tolov_bekor_v1(bigint,bigint,bigint,text,uuid)', 't2_zayavka_tolangan_v1(bigint,bigint,text)'] loop
    if to_regprocedure('public.' || t) is null then raise exception '% yo''q', t; end if;
    if has_function_privilege('anon', 'public.' || t, 'execute') or has_function_privilege('authenticated', 'public.' || t, 'execute') then
      raise exception 'anon/authenticated % ni chaqira oladi', t; end if;
    if not has_function_privilege('service_role', 'public.' || t, 'execute') then raise exception 'service_role % ni chaqira olmaydi', t; end if;
  end loop;
  foreach t in array array['_t2_zayavka_takror_iz_v1(uuid,bigint,text,text)', '_t2_zayavka_oy_yopiq_v1(bigint,timestamptz)', '_t2_zayavka_smeta_qator_v1(bigint,bigint)', '_t2_zayavka_buyurtma_qatorlari_v1(bigint,bigint[],boolean)', '_t2_zayavka_kirim_qoriq_trg()'] loop
    if to_regprocedure('public.' || t) is null then raise exception '% yo''q', t; end if;
    if has_function_privilege('anon', 'public.' || t, 'execute') or has_function_privilege('authenticated', 'public.' || t, 'execute') then
      raise exception 'anon/authenticated % ni chaqira oladi', t; end if;
  end loop;
  -- O'qishlar GET (/api/sb) orqali: STABLE bo'lishi shart.
  select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and proname in ('t2_zayavka_zanjir_v1', 't2_zayavka_kirimlar_v1', 't2_zayavka_tolangan_v1') and provolatile = 's';
  if n <> 3 then raise exception 'o''qish funksiyasi STABLE emas'; end if;
  select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and prosecdef
     and proname in ('t2_zayavka_xarid_storno_v1', 't2_zayavka_qator_bogla_v1', 't2_zayavka_zanjir_v1', 't2_zayavka_kirimlar_v1', '_t2_zayavka_takror_iz_v1',
       '_t2_zayavka_smeta_qator_v1', '_t2_zayavka_buyurtma_qatorlari_v1', 't2_zayavka_xarid_tolov_bekor_v1', 't2_zayavka_tolangan_v1', '_t2_zayavka_kirim_qoriq_trg', '_t2_zayavka_oy_yopiq_v1') and exists (select 1 from unnest(proconfig) c where c like 'search_path=%');
  if n <> 11 then raise exception 'SECURITY DEFINER + search_path: 11 o''rniga %', n; end if;
  select count(*) into n from information_schema.columns where table_schema = 'public'
     and (table_name, column_name) in (('t2_zayavka_xarid', 'storno_tarix'), ('t2_zayavka_xarid', 'tolov_tarix'), ('t2_zayavka_xarid', 'qaytarilgan'), ('t2_erp_taminot', 'smeta_qator_id'));
  if n <> 4 then raise exception 'ustunlar to''liq emas: %', n; end if;
  select count(*) into n from pg_trigger where tgrelid = 'public.t2_sklad_harakat'::regclass and tgenabled <> 'D' and tgname in ('t2_zayavka_kirim_qoriq_upd', 't2_zayavka_kirim_qoriq_del');
  if n <> 2 then raise exception 'korzinka qo''riqchisi to''liq emas: %', n; end if;
  if pg_get_viewdef('public.t2_korzinka'::regclass) not like '%storno_tarix%' then raise exception 't2_korzinka qaytarilgan kirimni chiqarib tashlamaydi'; end if;
  if to_regprocedure('public.t2_versiya_xabardorlik_audit_v1()') is not null then
    select count(*) into n from public.t2_versiya_xabardorlik_audit_v1();
    if n <> 0 then raise exception 'versiya qo''riqchisi % ta yozuv qaytardi', n; end if;
  end if;
  raise notice 'xarid kirimini qaytarish va zanjir sxemasi -- OK';
end $$;

rollback;
