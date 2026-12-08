-- Rollback: 20270212001000 - shaxsiy ish joyi funksiyalari olib tashlanadi, disk limiti eski (20270210000200) shaklga qaytadi.
-- Yaratilgan shaxsiy kompaniyalar va tokenlar O'CHIRILMAYDI (ma'lumot); faqat egasi bog'lamasi ustuni olib tashlanadi.
drop function if exists public.t2_kompaniya_shaxsiy_ta_minla_v1(bigint, uuid, boolean);
drop function if exists public.t2_kompaniya_shaxsiy_backfill_v1(boolean, integer);
drop function if exists public.t2_shaxs_yonalish_royxat_v1(bigint);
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
drop index if exists public.t2_kompaniya_shaxsiy_egasi_uq;
alter table public.t2_kompaniya drop column if exists shaxsiy_egasi_id;
notify pgrst, 'reload schema';
