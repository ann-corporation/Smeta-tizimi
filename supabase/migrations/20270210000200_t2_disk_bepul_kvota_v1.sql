-- Q1-TARIF-OBUNA-YOQ-20261205 (2-migratsiya) — disk bepul kvotasi (egasi qarori, 2026-12-05): disk AI token kabi hisoblanadi.
--   Bepul: shaxsiy maydon 100 MB (foydalanuvchiga), kompaniya 300 MB (jami). Ortig'i — keyinroq token bilan (narx qatori:
--   t2_token_narx_tolovchi amal_kodi='disk_ortiqcha', PR #886). Bu migratsiya #886 ga BOG'LIQ EMAS: faqat kvota va narx KODI.
-- Prod o'qish (2026-12-05): t2_token_sozlama disk_bepul_shaxsiy_bayt=209715200 (200 MB), disk_bepul_kompaniya_bayt=1073741824 (1 GB);
--   ishlatilgan hajm: kompaniya 123 = 76 966 495 bayt (73.4 MB), shaxsiy fayl 0; t2_hm_reja 0 qator; t2_hm_sozlama.ortiqcha=true 0 qator.
--   => hech kim yangi chegaradan (300 MB / 100 MB) oshmaydi.
-- Majburlash (o'zgarmagan): t2_hm_yuklash_reserve_v1 faqat YANGI yuklashni rad etadi (code 'KVOTA_TUGADI'); mavjud fayllar o'qiladi/yuklab olinadi
--   (t2_hm_yuklab_v1 kvotadan qat'i nazar ishlaydi), hech narsa o'chirilmaydi. Kvotadan oshgan kompaniya fayllari saqlanadi.
-- Nima o'zgaradi:
--   1) t2_token_sozlama: bepul limitlar 100 MB / 300 MB (qiymat + ustun DEFAULT).
--   2) _t2_hm_limit_v1: fallback 104857600 / 314572800 (mavjud t2_hm_reja qatorlari hisoblanaveradi; yangi reja sotilmaydi — OBUNA_YOQ).
--   3) _t2_hm_kvota_v1: javobga 'ortiqcha_narx_kodi':'disk_ortiqcha' (UI narxni narx jadvalidan ko'rsatadi). Token yechadigan YANGI kod yo'q.
-- Qaytarish: .rollback.sql (200 MB / 1 GB). Qabul: .acceptance.sql.

alter table public.t2_token_sozlama alter column disk_bepul_shaxsiy_bayt set default 104857600;    -- 100 MB
alter table public.t2_token_sozlama alter column disk_bepul_kompaniya_bayt set default 314572800;  -- 300 MB
update public.t2_token_sozlama set disk_bepul_shaxsiy_bayt = 104857600, disk_bepul_kompaniya_bayt = 314572800 where id = 1;

create or replace function public._t2_hm_limit_v1(p_kompaniya bigint)
 returns bigint language plpgsql stable security definer set search_path to 'public', 'pg_temp' as $function$
declare v_b bigint;
begin
  if p_kompaniya is null then
    return coalesce((select disk_bepul_shaxsiy_bayt from public.t2_token_sozlama where id = 1), 104857600);
  end if;
  v_b := (select max(t.disk_bayt) from public.t2_hm_reja r join public.t2_tarif t on t.kod = r.tarif_kod
           where r.kompaniya_id = p_kompaniya and r.holat = 'faol' and r.tugaydi >= current_date);
  return greatest(coalesce(v_b, 0), coalesce((select disk_bepul_kompaniya_bayt from public.t2_token_sozlama where id = 1), 314572800));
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
    'foiz', case when v_lim > 0 then round(v_used * 100.0 / v_lim, 1) end,
    -- Ortiqcha disk narxi narx jadvalidan (t2_token_narx_tolovchi, amal_kodi='disk_ortiqcha') olinadi; bu yerda faqat kod.
    'ortiqcha_narx_kodi', 'disk_ortiqcha');
end $function$;
