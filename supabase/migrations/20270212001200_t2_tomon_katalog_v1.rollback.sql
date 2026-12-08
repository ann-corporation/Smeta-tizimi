-- ROLLBACK: T2-TOMON-KATALOG-V1. Avvalgi t2_katalog_qidir_v1 (20261108000000) va t2_tomon_taklif_v1 (prod 2026-12-08) matnlari qaytariladi;
-- yangi RPC/view/indeks tushiriladi. Mavjud 'kontakt' aloqalar o'chirilmaydi (oddiy t2_tomon_aloqa qatorlari).
drop function if exists public.t2_tomon_faoliyat_ol_v1(bigint, bigint);
drop function if exists public.t2_tomon_hamkorlar_v1(bigint, bigint);
drop function if exists public.t2_tomon_profil_ol_v1(bigint, bigint);
create or replace function public.t2_katalog_qidir_v1(
  p_actor_id bigint, p_yonalish text default null, p_hudud text default null, p_matn text default null,
  p_tur text default null, p_limit integer default 20, p_keyin text default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb; v_soni integer; v_oxirgi text; v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
        v_ktur text := split_part(coalesce(p_keyin, ''), ':', 1);
        v_kid bigint := case when coalesce(p_keyin, '') ~ '^[st]:[0-9]{1,18}$' then split_part(p_keyin, ':', 2)::bigint end;
        v_matn text := nullif(btrim(coalesce(p_matn, '')), '');
        v_hudud text := nullif(btrim(coalesce(p_hudud, '')), '');
begin
  if not exists (select 1 from public.t2_foydalanuvchi where id = p_actor_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'ACTOR');
  end if;
  if p_tur is not null and p_tur not in ('shaxs', 'tashkilot') then return jsonb_build_object('ok', false, 'code', 'TUR'); end if;
  if v_matn is not null and length(v_matn) > 80 then return jsonb_build_object('ok', false, 'code', 'MATN'); end if;

  with shaxslar as (
    select 's'::text t, f.id, f.ism nom,
           array_agg(sy.yonalish order by sy.yonalish) yonalishlar,
           max(sy.hudud) hudud,
           (select min(k.id) from public.t2_azolik a join public.t2_kompaniya k on k.id = a.kompaniya_id
             where a.foydalanuvchi_id = f.id and a.holat = 'faol' and a.rol = 'boss' and k.turi = 'shaxsiy' and k.faol) kompaniya_id
      from public.t2_foydalanuvchi f
      join public.t2_shaxs_yonalish sy on sy.foydalanuvchi_id = f.id and sy.holat = 'faol' and sy.ochiq
      join public.t2_mutaxassis_profil mp on mp.foydalanuvchi_id = f.id and mp.ochiq
     where f.holat = 'faol' and coalesce(p_tur, 'shaxs') = 'shaxs'
       and (p_yonalish is null or sy.yonalish = p_yonalish)
       and (v_hudud is null or sy.hudud ilike '%' || v_hudud || '%')
       and (v_matn is null or f.ism ilike '%' || v_matn || '%')
     group by f.id, f.ism
  ), tashkilotlar as (
    select 't'::text t, k.id, k.nom,
           array_agg(kf.yonalish order by kf.yonalish) yonalishlar,
           max(kf.hudud) hudud, k.id kompaniya_id
      from public.t2_kompaniya k
      join public.t2_kompaniya_faoliyat kf on kf.kompaniya_id = k.id and kf.holat = 'faol'
     where k.faol and coalesce(k.ochiq_profil, false) and k.turi = 'tashkilot' and coalesce(p_tur, 'tashkilot') = 'tashkilot'
       and (p_yonalish is null or kf.yonalish = p_yonalish)
       and (v_hudud is null or kf.hudud ilike '%' || v_hudud || '%')
       and (v_matn is null or k.nom ilike '%' || v_matn || '%')
     group by k.id, k.nom
  ), hammasi as (
    select * from shaxslar union all select * from tashkilotlar
  ), sahifa as (
    select h.* from hammasi h
     where v_kid is null or (h.t, h.id) > (v_ktur, v_kid)
     order by h.t, h.id limit v_limit
  )
  select coalesce(jsonb_agg(jsonb_build_object(
              'tur', case s.t when 's' then 'shaxs' else 'tashkilot' end, 'id', s.id, 'nom', s.nom,
              'yonalishlar', to_jsonb(s.yonalishlar), 'hudud', s.hudud, 'kompaniya_id', s.kompaniya_id,
              'reyting', (select round(avg(b.ball)::numeric, 2) from public.t2_baho b where b.baholangan_kompaniya_id = s.kompaniya_id),
              'baho_soni', (select count(*) from public.t2_baho b where b.baholangan_kompaniya_id = s.kompaniya_id)
            ) order by s.t, s.id), '[]'::jsonb),
         count(*),
         (array_agg(s.t || ':' || s.id order by s.t desc, s.id desc))[1]
    into v, v_soni, v_oxirgi
    from sahifa s;
  return jsonb_build_object('ok', true, 'qatorlar', v, 'keyin', case when v_soni = v_limit then v_oxirgi end);
end $$;;

drop view if exists public.t2_tomon_ochiq_profil_v;
drop function if exists public._t2_tomon_yozish_id_v1(bigint);
drop index if exists public.t2_kompaniya_ochiq_profil_idx;
-- avvalgi t2_tomon_taklif_v1
CREATE OR REPLACE FUNCTION public.t2_tomon_taklif_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qabul_kompaniya_id bigint, p_qabul_inn text, p_qabul_nom text, p_taklif_rol text, p_qabul_rol text, p_turi text, p_nom text, p_izoh text, p_kod_xesh text, p_operation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_qabul bigint := p_qabul_kompaniya_id; v_inn text := nullif(btrim(coalesce(p_qabul_inn, '')), '');
  v_id bigint; v_old public.t2_tomon_aloqa;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  if p_operation_id is not null then
    select * into v_old from public.t2_tomon_aloqa where taklif_kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'holat', v_old.holat, 'qayta', true, 'kod_kerak', v_old.qabul_kompaniya_id is null); end if;
  end if;
  if length(btrim(coalesce(p_taklif_rol, ''))) < 2 or length(btrim(coalesce(p_qabul_rol, ''))) < 2 then
    return jsonb_build_object('ok', false, 'code', 'ROL_KERAK', 'error', 'Ikkala tomonning roli kerak (masalan: pudratchi / zakazchik)');
  end if;
  if v_inn is not null and v_inn !~ '^[0-9]{9}$' then return jsonb_build_object('ok', false, 'code', 'INN_NOTOGRI', 'error', 'INN 9 raqamdan iborat bo''lishi kerak'); end if;
  if v_qabul is null and v_inn is not null then
    select k.id into v_qabul from public.t2_kompaniya k where k.inn = v_inn and k.faol and k.id <> p_kompaniya_id order by k.id limit 1;
  elsif v_qabul is not null and not exists (select 1 from public.t2_kompaniya k where k.id = v_qabul and k.inn is not null and k.inn = v_inn) then
    return jsonb_build_object('ok', false, 'code', 'INN_MOS_EMAS', 'error', 'Kompaniya INN si mos emas — avval INN bo''yicha qidiring');
  end if;
  if v_qabul is not null then
    if v_qabul = p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'OZI', 'error', 'Kompaniya o''zi bilan aloqa o''rnata olmaydi'); end if;
    if not exists (select 1 from public.t2_kompaniya k where k.id = v_qabul and k.faol) then
      return jsonb_build_object('ok', false, 'code', 'KOMPANIYA_YOQ', 'error', 'Kompaniya topilmadi');
    end if;
    if exists (select 1 from public.t2_tomon_aloqa a
                where least(a.taklif_kompaniya_id, a.qabul_kompaniya_id) = least(p_kompaniya_id, v_qabul)
                  and greatest(a.taklif_kompaniya_id, a.qabul_kompaniya_id) = greatest(p_kompaniya_id, v_qabul)
                  and lower(a.turi) = lower(btrim(coalesce(nullif(p_turi, ''), 'shartnoma'))) and lower(a.taklif_rol) = lower(btrim(p_taklif_rol)) and lower(a.qabul_rol) = lower(btrim(p_qabul_rol))
                  and a.holat in ('taklif','faol','toxtatilgan')) then
      return jsonb_build_object('ok', false, 'code', 'ALLAQACHON', 'error', 'Bu tomon bilan shu turdagi aloqa allaqachon mavjud');
    end if;
  elsif p_kod_xesh is null or length(p_kod_xesh) < 32 then
    return jsonb_build_object('ok', false, 'code', 'KOD_KERAK', 'error', 'Tizimda topilmagan tomon uchun taklif kodi kerak');
  end if;
  insert into public.t2_tomon_aloqa (taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, turi, nom, qabul_nom, qabul_inn, kod_xesh, kod_muddati, holat, taklif_actor_id, izoh, operation_id)
  values (p_kompaniya_id, v_qabul, btrim(p_taklif_rol), btrim(p_qabul_rol), lower(btrim(coalesce(nullif(p_turi, ''), 'shartnoma'))), nullif(btrim(coalesce(p_nom, '')), ''),
          nullif(btrim(coalesce(p_qabul_nom, '')), ''), v_inn,
          case when v_qabul is null then p_kod_xesh end, case when v_qabul is null then now() + interval '7 days' end,
          'taklif', p_actor_id, nullif(btrim(coalesce(p_izoh, '')), ''), p_operation_id)
  returning id into v_id;
  perform public._t2_tomon_hodisa_yoz(v_id, null, p_kompaniya_id, p_actor_id, 'taklif', p_izoh, jsonb_build_object('qabul_kompaniya_id', v_qabul, 'taklif_rol', p_taklif_rol, 'qabul_rol', p_qabul_rol));
  return jsonb_build_object('ok', true, 'id', v_id, 'holat', 'taklif', 'kod_kerak', v_qabul is null);
end $function$
;
