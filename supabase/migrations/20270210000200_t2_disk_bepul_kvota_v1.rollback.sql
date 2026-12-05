-- Orqaga qaytarish: Q1-TARIF-OBUNA-YOQ-20261205 (2-migratsiya, disk bepul kvotasi). Bepul limitlar 200 MB / 1 GB ga qaytadi;
-- funksiya matnlari 20270111000100_t2_hujjat_maydoni_v1 dagi ta'rif bilan bir xil. Qiymat faqat shu migratsiya qo'ygan holatda bo'lsa tiklanadi
-- (oraliqda superadmin boshqa qiymat qo'ygan bo'lsa — tegilmaydi).
alter table public.t2_token_sozlama alter column disk_bepul_shaxsiy_bayt set default 209715200;
alter table public.t2_token_sozlama alter column disk_bepul_kompaniya_bayt set default 1073741824;
update public.t2_token_sozlama set disk_bepul_shaxsiy_bayt = 209715200 where id = 1 and disk_bepul_shaxsiy_bayt = 104857600;
update public.t2_token_sozlama set disk_bepul_kompaniya_bayt = 1073741824 where id = 1 and disk_bepul_kompaniya_bayt = 314572800;

create or replace function public._t2_hm_limit_v1(p_kompaniya bigint)
 returns bigint language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
declare v_b bigint;
begin
  if p_kompaniya is null then
    return coalesce((select disk_bepul_shaxsiy_bayt from public.t2_token_sozlama where id = 1), 209715200);
  end if;
  v_b := (select max(t.disk_bayt) from public.t2_hm_reja r join public.t2_tarif t on t.kod = r.tarif_kod
           where r.kompaniya_id = p_kompaniya and r.holat = 'faol' and r.tugaydi >= current_date);
  return greatest(coalesce(v_b, 0), coalesce((select disk_bepul_kompaniya_bayt from public.t2_token_sozlama where id = 1), 1073741824));
end $function$;

create or replace function public._t2_hm_kvota_v1(p_kompaniya bigint, p_egasi bigint)
 returns jsonb language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
declare v_used bigint; v_lim bigint := public._t2_hm_limit_v1(p_kompaniya); v_chegara bigint; v_ort boolean := false; v_max bigint;
begin
  select coalesce(sum(v.bayt), 0) into v_used from public.t2_hm_versiya v join public.t2_hm_fayl f on f.id = v.fayl_id
   where (p_kompaniya is not null and f.kompaniya_id = p_kompaniya) or (p_kompaniya is null and f.egasi_foydalanuvchi_id = p_egasi);
  v_chegara := v_lim;
  if p_kompaniya is not null then
    select coalesce(s.ortiqcha, false) into v_ort from public.t2_hm_sozlama s where s.kompaniya_id = p_kompaniya;
    if coalesce(v_ort, false) and public.t2_token_balans(p_kompaniya) > 0 then
      select disk_ortiqcha_max_bayt into v_max from public.t2_token_sozlama where id = 1;
      v_chegara := v_lim + coalesce(v_max, 0);
    end if;
  end if;
  return jsonb_build_object('ishlatilgan', v_used, 'limit', v_lim, 'chegara', v_chegara, 'ortiqcha', coalesce(v_ort, false),
    'foiz', case when v_lim > 0 then round(v_used * 100.0 / v_lim, 1) end);
end $function$;
