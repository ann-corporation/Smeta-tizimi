-- Qabul (faqat o'qish): Q1-TARIF-OBUNA-YOQ-20261205. Obuna narxi/rejasi hech bir public funksiyada qolmagan; jadvallar joyida; token oqimi tegilmagan.
do $$
declare v_x text;
begin
  -- Jadvallar 1-qadamda o'chirilmaydi.
  if to_regclass('public.t2_tarif') is null or to_regclass('public.t2_obuna') is null then raise exception 'OBUNA_YOQ: t2_tarif/t2_obuna jadvali yo''q (1-qadamda DROP bo''lmaydi)'; end if;
  -- Faol obuna qolmagan.
  if exists (select 1 from public.t2_obuna where holat = 'faol') then raise exception 'OBUNA_YOQ: faol t2_obuna qatori qoldi'; end if;
  if exists (select 1 from public.t2_tarif where tur = 'reja' and faol) then raise exception 'OBUNA_YOQ: faol reja-tarif qoldi'; end if;
  -- t2_obuna ni hech bir public funksiya o'qimaydi/yozmaydi.
  select string_agg(p.proname, ', ') into v_x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosrc ~* 't2_obuna(?![a-z_])' and p.proname <> 't2_obuna_belgila_v1';
  if v_x is not null then raise exception 'OBUNA_YOQ: t2_obuna ga tegadigan funksiya: %', v_x; end if;
  -- t2_tarif ni faqat disk KVOTA funksiyalari o'qiydi va ular narx (narx_som) chiqarmaydi.
  select string_agg(p.proname, ', ') into v_x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prosrc ~* 't2_tarif(?![a-z_])' and p.proname not in ('_t2_hm_limit_v1', 't2_hm_admin_v1');
  if v_x is not null then raise exception 'OBUNA_YOQ: t2_tarif ga tegadigan kutilmagan funksiya: %', v_x; end if;
  select string_agg(p.proname, ', ') into v_x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('_t2_hm_limit_v1', 't2_hm_admin_v1') and p.prosrc ~* 'narx_som';
  if v_x is not null then raise exception 'OBUNA_YOQ: disk funksiyasi narx chiqaradi: %', v_x; end if;
  -- Obuna narxi/rejasi chiqaradigan kalitlar yo'q.
  select string_agg(p.proname, ', ') into v_x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('t2_token_holat_v1', 't2_boshqaruv_umumiy_v1', 't2_boshqaruv_kompaniyalar_v1')
     and (p.prosrc ~ '''(obuna|tariflar|disk_tariflar|obunalar|oylik_tushum_som|tarif)''');
  if v_x is not null then raise exception 'OBUNA_YOQ: obuna kaliti qaytariladi: %', v_x; end if;
  -- Sotuvchi funksiyalar aniq rad qaytaradi.
  select string_agg(p.proname, ', ') into v_x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('t2_obuna_belgila_v1', 't2_boshqaruv_tarif_saqla_v1', 't2_hm_reja_ol_v1') and p.prosrc !~ 'OBUNA_YOQ';
  if v_x is not null then raise exception 'OBUNA_YOQ: sotuvchi funksiya rad qaytarmaydi: %', v_x; end if;
  -- Onboarding obuna yozmaydi, token bonusi esa qoladi.
  select string_agg(p.proname, ', ') into v_x from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('t2_sinov_boshlash_v1', 't2_kompaniya_ozi_och_v1') and p.prosrc ~* 'insert into public\.t2_obuna';
  if v_x is not null then raise exception 'OBUNA_YOQ: onboarding hali obuna yozadi: %', v_x; end if;
  -- Token oqimi tegilmagan.
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 't2_sinov_boshlash_v1' and p.prosrc like '%sinov_boshlangich%') then raise exception 'OBUNA_YOQ: sinov token bonusi yo''q'; end if;
  if not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 't2_token_holat_v1' and p.prosrc like '%paketlar%' and p.prosrc like '%narxlar%' and p.prosrc like '%harakatlar%') then raise exception 'OBUNA_YOQ: t2_token_holat_v1 token ma''lumotini yo''qotgan'; end if;
  -- Grantlar.
  if exists (select 1 from pg_roles where rolname = 'anon') and (has_table_privilege('anon', 'public.t2_tarif', 'select') or has_table_privilege('anon', 'public.t2_obuna', 'select')) then raise exception 'OBUNA_YOQ: anon o''qiy oladi'; end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') and (has_table_privilege('authenticated', 'public.t2_tarif', 'select') or has_table_privilege('authenticated', 'public.t2_obuna', 'select')) then raise exception 'OBUNA_YOQ: authenticated o''qiy oladi'; end if;
end $$;
