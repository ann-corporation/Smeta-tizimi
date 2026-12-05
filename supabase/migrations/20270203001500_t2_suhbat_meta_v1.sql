-- Suhbat (messenger) M1 meta: FAQAT ikki o'qish funksiyasi, yangi jadval YO'Q (DB 498/500 MB; xabarlar Durable Object'da,
-- ADR docs/architecture/SUHBAT_ADR_2026-12.md). Chaqiruvchi: BFF /api/suhbat (service_role), aktor faqat sessiyadan.
-- Mavjud yadro qayta ishlatiladi: _t2_actor_faol_v1, _t2_azo_kompaniyadosh_v1, _t2_profil_min_v1 (t2_username_v1).

-- Suhbatga qo'shish ruxsati (M1; 1:1 ham, guruh ham): har id faol va aktor bilan kamida bitta umumiy faol kompaniyada.
-- p_kompaniya_id berilsa (kompaniya guruhi) — aktor ham, id ham AYNAN shu kompaniyaning faol a'zosi. Tomon aloqasi/kontaktlar — M2.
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

-- Suhbat ro'yxati/a'zolari uchun ism (id -> {id, ism, username, avatar_rang}). Idlarni BFF faqat Worker a'zoligidan oladi
-- (shaxsiy 1:1 hamrohi kompaniyadan chiqqan bo'lsa ham ismi ko'rinadi — yozishma foydalanuvchiniki). Telefon/email qaytmaydi.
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

revoke all on function public.t2_suhbat_hamroh_ruxsat_v1(bigint, bigint[], bigint), public.t2_suhbat_profillar_v1(bigint, bigint[]) from public, anon, authenticated;
grant execute on function public.t2_suhbat_hamroh_ruxsat_v1(bigint, bigint[], bigint), public.t2_suhbat_profillar_v1(bigint, bigint[]) to service_role;
