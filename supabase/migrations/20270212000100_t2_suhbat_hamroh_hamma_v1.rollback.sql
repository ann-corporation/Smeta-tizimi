-- Orqaga qaytarish: yangi funksiyalar va maxfiylik jadvallari olinadi; ruxsat/profillar M1 (umumiy faol kompaniya, blok/sozlamasiz) holatiga qaytadi.
-- Foydalanuvchi sozlamalari/blok/kontaktlari bo'lsa — to'xtaydi (ma'lumotni jimgina yo'qotmaslik uchun).
do $r$ begin
  if exists (select 1 from public.t2_suhbat_sozlama) or exists (select 1 from public.t2_suhbat_blok) or exists (select 1 from public.t2_suhbat_kontakt) then
    raise exception 'SUHBAT_ROLLBACK_NONEMPTY: avval sozlama/blok/kontakt ma''lumotini arxivlang';
  end if;
end $r$;
drop function if exists public.t2_suhbat_odam_qidir_v1(bigint, text, integer);
drop function if exists public.t2_suhbat_guruh_ruxsat_v1(bigint, bigint[]);
drop function if exists public.t2_suhbat_yozish_mumkin_v1(bigint, bigint);
drop function if exists public.t2_suhbat_faollik_korish_v1(bigint, bigint[]);
drop function if exists public.t2_suhbat_telefon_korish_v1(bigint, bigint);
drop function if exists public.t2_suhbat_sozlama_ol_v1(bigint);
drop function if exists public.t2_suhbat_sozlama_yoz_v1(bigint, jsonb);
drop function if exists public.t2_suhbat_blok_v1(bigint, bigint, boolean);
drop function if exists public.t2_suhbat_kontakt_v1(bigint, bigint, boolean);

create or replace function public.t2_suhbat_hamroh_ruxsat_v1(p_actor_id bigint, p_idlar bigint[], p_kompaniya_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v_ok bigint[]; v_prof jsonb;
begin
  if not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if p_idlar is null or cardinality(p_idlar) = 0 or cardinality(p_idlar) > 200 then return jsonb_build_object('ok', false, 'code', 'IDLAR_NOTOGRI'); end if;
  if p_kompaniya_id is not null and not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol') then
    return jsonb_build_object('ok', true, 'ruxsat', '[]'::jsonb, 'profillar', '{}'::jsonb);
  end if;
  select coalesce(array_agg(u.id order by u.id), '{}'), coalesce(jsonb_object_agg(u.id::text, public._t2_profil_min_v1(u.id)), '{}'::jsonb)
    into v_ok, v_prof
    from public.t2_foydalanuvchi u
   where u.id = any (p_idlar) and u.id <> p_actor_id and coalesce(u.holat, 'faol') = 'faol'
     and case when p_kompaniya_id is null then public._t2_azo_kompaniyadosh_v1(p_actor_id, u.id)
              else exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = u.id and a.holat = 'faol') end;
  return jsonb_build_object('ok', true, 'ruxsat', to_jsonb(v_ok), 'profillar', v_prof);
end $f$;

create or replace function public.t2_suhbat_profillar_v1(p_actor_id bigint, p_idlar bigint[]) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v_r jsonb;
begin
  if not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if p_idlar is null or cardinality(p_idlar) > 200 then return jsonb_build_object('ok', false, 'code', 'IDLAR_NOTOGRI'); end if;
  select coalesce(jsonb_object_agg(u.id::text, public._t2_profil_min_v1(u.id)), '{}'::jsonb) into v_r
    from public.t2_foydalanuvchi u where u.id = any (p_idlar);
  return jsonb_build_object('ok', true, 'profillar', v_r);
end $f$;

drop function if exists public._t2_suhbat_qoida_v1(bigint, bigint, text);
drop function if exists public._t2_suhbat_kontakt_v1(bigint, bigint);
drop function if exists public._t2_suhbat_blok_v1(bigint, bigint);
drop table if exists public.t2_suhbat_kontakt;
drop table if exists public.t2_suhbat_blok;
drop table if exists public.t2_suhbat_sozlama;
grant execute on function public.t2_suhbat_hamroh_ruxsat_v1(bigint, bigint[], bigint), public.t2_suhbat_profillar_v1(bigint, bigint[]) to service_role;
