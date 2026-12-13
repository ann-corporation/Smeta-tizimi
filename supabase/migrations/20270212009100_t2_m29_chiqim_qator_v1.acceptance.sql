-- Acceptance: material izi 1-bosqich (M-29 chiqimi -> smeta qatori). Faqat migratsiya qo'llangandan keyin, BITTA tranzaksiya, ROLLBACK.
-- Sintetik kompaniya/obyekt/smeta (ishlab turgan ma'lumotga tegmaydi). Ruxsat tekshiruvlari sinov aktori uchun mavjud a'zolik talab qiladi,
-- shuning uchun bu yerda faqat sxema va cheklovlar tekshiriladi; funksiyalar xulqi supabase/tests/m29-chiqim-qator-pglite.mjs da.
begin;

do $$
declare n int;
begin
  if to_regclass('public.t2_m29_chiqim_qator') is null then raise exception 't2_m29_chiqim_qator yo''q'; end if;
  if to_regprocedure('public.t2_m29_bajar_v2(bigint,bigint,bigint,text,jsonb,uuid,boolean,boolean)') is null then raise exception 't2_m29_bajar_v2 yo''q'; end if;
  if to_regprocedure('public.t2_m29_chiqim_izi_v1(bigint,bigint,bigint,text)') is null then raise exception 't2_m29_chiqim_izi_v1 yo''q'; end if;
  if to_regprocedure('public.t2_m29_bajar_v1(bigint,bigint,bigint,text,jsonb,uuid,boolean,boolean)') is null then raise exception 'v1 o''chib ketgan'; end if;
  select count(*) into n from pg_class c where c.relname = 't2_m29_chiqim_qator' and c.relrowsecurity;
  if n <> 1 then raise exception 'RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_m29_chiqim_qator', 'select') or has_table_privilege('authenticated', 'public.t2_m29_chiqim_qator', 'select') then
    raise exception 'anon/authenticated jadvalni o''qiy oladi'; end if;
  if has_function_privilege('authenticated', 'public.t2_m29_bajar_v2(bigint,bigint,bigint,text,jsonb,uuid,boolean,boolean)', 'execute') then
    raise exception 'authenticated v2 ni chaqira oladi'; end if;
  select count(*) into n from public.t2_m29_chiqim_qator;
  raise notice 'bog''lanishlar: % (yangi jadval, 0 kutiladi)', n;
  select count(*) into n from public.t2_versiya_xabardorlik_audit_v1();
  if n <> 0 then raise exception 'versiya qo''riqchisi % ta yozuv qaytardi', n; end if;
  raise notice 'material izi 1-bosqich sxemasi -- OK';
end $$;

rollback;
