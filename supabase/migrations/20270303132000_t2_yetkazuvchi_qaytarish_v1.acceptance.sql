-- Acceptance 20270303132000: faqat migratsiya qo'llangandan keyin, BITTA tranzaksiya, ROLLBACK. Ishlab turgan ma'lumotga tegmaydi:
-- sxema, grant, RLS, search_path va STABLE. Xulqi — supabase/tests/yetkazuvchi-qaytarish-pglite.mjs da.
begin;

do $$
declare n int; t text;
begin
  foreach t in array array['t2_yetkazuvchiga_qaytar_v1(bigint,bigint,bigint,jsonb,uuid)', 't2_yetkazuvchi_qaytarish_royxat_v1(bigint,bigint,bigint)',
    't2_ombor_zayavka_keldi_v1(bigint,bigint,bigint,bigint,bigint)', 't2_yetkazish_kechikish_v1(date)', '_t2_qaytarish_kirim_qoriq_trg()'] loop
    if to_regprocedure('public.' || t) is null then raise exception '% yo''q', t; end if;
    if has_function_privilege('anon', 'public.' || t, 'execute') or has_function_privilege('authenticated', 'public.' || t, 'execute') then
      raise exception 'anon/authenticated % ni chaqira oladi', t; end if;
    if t not like '\_%' and not has_function_privilege('service_role', 'public.' || t, 'execute') then raise exception 'service_role % ni chaqira olmaydi', t; end if;
  end loop;
  select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and prosecdef
     and proname in ('t2_yetkazuvchiga_qaytar_v1', 't2_yetkazuvchi_qaytarish_royxat_v1', 't2_ombor_zayavka_keldi_v1', 't2_yetkazish_kechikish_v1', '_t2_qaytarish_kirim_qoriq_trg')
     and exists (select 1 from unnest(proconfig) c where c like 'search_path=%');
  if n <> 5 then raise exception 'SECURITY DEFINER + search_path: 5 o''rniga %', n; end if;
  if (select provolatile from pg_proc where oid = 'public.t2_yetkazuvchi_qaytarish_royxat_v1(bigint,bigint,bigint)'::regprocedure) <> 's' then raise exception 'o''qish funksiyasi STABLE emas'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_yetkazuvchi_qaytarish'::regclass) then raise exception 'RLS o''chiq'; end if;
  if has_table_privilege('anon', 'public.t2_yetkazuvchi_qaytarish', 'select') or has_table_privilege('authenticated', 'public.t2_yetkazuvchi_qaytarish', 'select') then
    raise exception 'dalolatnoma jadvali ochiq'; end if;
  select count(*) into n from pg_trigger where tgrelid = 'public.t2_sklad_harakat'::regclass and tgenabled <> 'D' and tgname in ('t2_qaytarish_kirim_qoriq_upd', 't2_qaytarish_kirim_qoriq_del');
  if n <> 2 then raise exception 'korzinka qo''riqchisi to''liq emas: %', n; end if;
  if pg_get_viewdef('public.t2_korzinka'::regclass) not like '%storno_tarix%' or pg_get_viewdef('public.t2_korzinka'::regclass) not like '%t2_yetkazuvchi_qaytarish%' then
    raise exception 't2_korzinka qaytarilgan kirimni chiqarib tashlamaydi'; end if;
  select count(*) into n from public.t2_outbox_mavzu_ruxsat where mavzu_naqsh in ('taminot.kechikdi', 'buyurtma.kechikdi', 'buyurtma.topshirish_kechikdi');
  if n <> 3 then raise exception 'mavzu ruxsatlari to''liq emas: %', n; end if;
  if not ('yetkazish' = any (public._t2_bildirishnoma_guruhlar_v1())) then raise exception 'bildirishnoma guruhi yo''q: yetkazish'; end if;
  select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and proname in ('t2_sklad_kirish_nazorat_yoz_v1', 't2_sklad_kirish_nazorat_yop_v1', 't2_yetkazuvchiga_qaytar_v1')
     and prosrc like '%''quality.decide''%' and prosrc like '%''document.write''%';
  if n <> 3 then raise exception 'rad va qaytarish ruxsati: 3 o''rniga %', n; end if;
  if to_regprocedure('public.t2_versiya_xabardorlik_audit_v1()') is not null then
    select count(*) into n from public.t2_versiya_xabardorlik_audit_v1();
    if n <> 0 then raise exception 'versiya qo''riqchisi % ta yozuv qaytardi', n; end if;
  end if;
  raise notice 'yetkazuvchiga qaytarish, omborchi kirimi va kechikish sxemasi -- OK';
end $$;

rollback;
