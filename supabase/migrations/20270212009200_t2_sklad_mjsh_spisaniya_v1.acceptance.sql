-- Acceptance: material izi 2-bosqich. Faqat migratsiya qo'llangandan keyin, BITTA tranzaksiya, ROLLBACK.
-- Ishlab turgan ma'lumotga tegmaydi: sxema, RLS, grantlar, trigger va versiya qo'riqchisi tekshiriladi;
-- funksiyalar xulqi supabase/tests/sklad-mjsh-spisaniya-pglite.mjs da (14 ta sinov).
begin;

do $$
declare n int; t text;
begin
  -- Bog'liqlik: partiya izi ostatka bilan bir xil nom guruhlashini ishlatadi (20270101000000_t2_ombor_tayyor_v1).
  if to_regprocedure('public.t2_ombor_guruh_kaliti_v1(bigint,text)') is null or to_regprocedure('public.t2_ombor_kalit_v1(text)') is null then
    raise exception 't2_ombor_guruh_kaliti_v1 / t2_ombor_kalit_v1 yo''q (20270101000000 migratsiyasi kerak)'; end if;
  foreach t in array array['t2_sklad_mjsh', 't2_sklad_mjsh_akt', 't2_sklad_mjsh_kirim', 't2_m29_tasdiq'] loop
    if to_regclass('public.' || t) is null then raise exception '% yo''q', t; end if;
    select count(*) into n from pg_class c where c.relname = t and c.relnamespace = 'public'::regnamespace and c.relrowsecurity;
    if n <> 1 then raise exception '% RLS yoqilmagan', t; end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('authenticated', 'public.' || t, 'select') then
      raise exception 'anon/authenticated % ni o''qiy oladi', t; end if;
  end loop;
  foreach t in array array[
    't2_sklad_mjsh_tayinla_v1(bigint,bigint,bigint,bigint,text,uuid)', 't2_sklad_mjsh_qabul_v1(bigint,bigint,bigint,jsonb,uuid)',
    't2_sklad_mjsh_kirim_tasdiq_v1(bigint,bigint,bigint,numeric,text,uuid)', 't2_m29_tasdiq_yarat_v1(bigint,bigint,bigint,text,jsonb,uuid)',
    't2_m29_tasdiq_pto_v1(bigint,bigint,bigint,text,jsonb,text,uuid)', 't2_m29_tasdiq_mjsh_v1(bigint,bigint,bigint,text,text,uuid)',
    't2_m29_tasdiq_bugalter_v1(bigint,bigint,bigint,text,text,uuid)', 't2_sklad_mjsh_holat_v1(bigint,bigint,bigint)',
    't2_sklad_navbatim_v1(bigint,bigint)', 't2_sklad_partiya_izi_v1(bigint,bigint,bigint,text)'] loop
    if to_regprocedure('public.' || t) is null then raise exception '% yo''q', t; end if;
    if has_function_privilege('authenticated', 'public.' || t, 'execute') or has_function_privilege('anon', 'public.' || t, 'execute') then
      raise exception 'anon/authenticated % ni chaqira oladi', t; end if;
  end loop;
  -- O'qish funksiyalari GET (/api/sb) orqali: STABLE bo'lishi shart.
  select count(*) into n from pg_proc where pronamespace = 'public'::regnamespace and provolatile <> 's'
     and proname in ('t2_sklad_mjsh_holat_v1', 't2_sklad_navbatim_v1', 't2_sklad_partiya_izi_v1');
  if n <> 0 then raise exception 'o''qish funksiyasi STABLE emas'; end if;
  select count(*) into n from pg_trigger where not tgisinternal and tgname in ('t2_sklad_mjsh_akt_qotir', 't2_m29_tasdiq_qotir');
  if n <> 2 then raise exception 'o''zgarmaslik triggerlari yo''q'; end if;
  if to_regprocedure('public.t2_m29_bajar_v2(bigint,bigint,bigint,text,jsonb,uuid,boolean,boolean)') is null then raise exception 't2_m29_bajar_v2 kerak (009100)'; end if;
  select count(*) into n from public.t2_versiya_xabardorlik_audit_v1();
  if n <> 0 then raise exception 'versiya qo''riqchisi % ta yozuv qaytardi', n; end if;
  raise notice 'material izi 2-bosqich sxemasi -- OK';
end $$;

rollback;
