-- Qabul (faqat o'qish): DISK-ORTIQCHA-TOKEN-20261208.
do $$
declare v_t numeric; v_gb numeric;
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_token_sozlama' and column_name = 'disk_r2_usd_gb_oy') then
    raise exception 'DISK_ORTIQCHA: disk_r2_usd_gb_oy ustuni yo''q'; end if;
  if to_regclass('public.t2_hm_xotira_oy') is null then raise exception 'DISK_ORTIQCHA: t2_hm_xotira_oy yo''q'; end if;
  if to_regprocedure('public.t2_disk_ortiqcha_yech_v1(date)') is null then raise exception 'DISK_ORTIQCHA: yech funksiyasi yo''q'; end if;
  if has_function_privilege('authenticated', 'public.t2_disk_ortiqcha_yech_v1(date)', 'execute') or has_function_privilege('anon', 'public.t2_disk_ortiqcha_yech_v1(date)', 'execute') then
    raise exception 'DISK_ORTIQCHA: yech funksiyasi anon/authenticated ga ochiq'; end if;
  if public._t2_disk_ortiqcha_token_v1(null, current_date) is not null then raise exception 'DISK_ORTIQCHA: null -> null kutilgan'; end if;
  if public._t2_disk_ortiqcha_token_v1(0, current_date) <> 0 then raise exception 'DISK_ORTIQCHA: 0 -> 0 kutilgan'; end if;
  v_t := public._t2_disk_ortiqcha_token_v1(1024::numeric * 1073741824 * 30, date '2027-02-15');
  v_gb := public._t2_disk_ortiqcha_token_v1(1073741824::numeric, date '2027-02-15');
  if v_t is not null and (v_t <= 0 or v_gb is null or v_t < v_gb) then raise exception 'DISK_ORTIQCHA: hisob monoton emas (% / %)', v_t, v_gb; end if;
  if not exists (select 1 from pg_proc p where p.proname = 't2_hm_hisobla_v1' and p.prosrc like '%t2_disk_ortiqcha_yech_v1%') then
    raise exception 'DISK_ORTIQCHA: t2_hm_hisobla_v1 yadroga topshirmaydi'; end if;
  if not exists (select 1 from pg_trigger where tgname = 't2_disk_qarz_yech') then raise exception 'DISK_ORTIQCHA: qarz triggeri yo''q'; end if;
  if (public._t2_hm_kvota_v1(null, -1)) ? 'qarz_blok' is not true then raise exception 'DISK_ORTIQCHA: kvota javobida qarz_blok yo''q'; end if;
end $$;
