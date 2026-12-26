-- 20270301170000 ni qaytarish. Saqlangan sanoq/perasxod yozuvlari bo'lsa jadval O'CHIRILMAYDI (ma'lumot yo'qolmasin) - faqat funksiyalar olinadi.
begin;
drop function if exists public.t2_ombor_zayavka_qaytar_v1(bigint, bigint, bigint, bigint, bigint);
drop function if exists public.t2_ombor_qayd_yoz_v1(bigint, bigint, bigint, text, bigint, date, jsonb, uuid);
drop function if exists public.t2_ombor_qayd_oxirgi_v1(bigint, bigint, bigint, text, bigint);
do $$
declare v_bor boolean := false;
begin
  if to_regclass('public.t2_ombor_qayd') is not null then
    execute 'select exists (select 1 from public.t2_ombor_qayd)' into v_bor;
    if not v_bor then execute 'drop table public.t2_ombor_qayd'; end if;
  end if;
end $$;
commit;
