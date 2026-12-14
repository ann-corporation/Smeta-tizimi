-- T2-ISH-JOYI-SHAXSIY-STOL-V1 (egasi 08.12, tartib 1: «Shaxs birinchi» — kompaniyasiz kirish; E7 §1, Fable §3.2).
-- QO'LLANMAYDI (egasi tasdiqlaydi). Jadval YO'Q: shaxsiy ish joyi (20270212001000), taklif (t2_kompaniya_taklif), modul (t2_capability) MAVJUD.
--
--  1) t2_ish_joyi_shaxsiy_stol_v1(actor) — kirishdan keyingi BITTA o'qish: shaxsiy ish joyi (kompaniyasiz odam shu yerga tushadi), tashkilot a'zoliklari
--     (ixtiyoriy — bo'sh bo'lishi mumkin), kelgan takliflar (kompaniyaga qo'shilish), shaxsiy joydagi modullar va yo'nalishlar.
--     `kompaniyasiz` = hech bir tashkilotda faol a'zolik yo'q; `tavsiya_ish_joyi_id` = qaysi joyga tushirish (kompaniyasiz -> shaxsiy; aks holda NULL = klient eslab qolgan joy).
--  2) t2_ish_joyi_shaxsiy_modul_v1(actor, modul, holat, operation_id) — odam O'Z shaxsiy ish joyidagi modulni erkin yoqadi/o'chiradi
--     (masalan prorab o'z uyi uchun smeta modulini). Faqat o'z shaxsiy joyi: boshqa joy/tashkilot uchun bu funksiya ishlamaydi; amalda mavjud
--     t2_capability_override_set_v1 (versiya, audit, idempotent) chaqiriladi — yangi ruxsat yo'li YO'Q. Yo'nalish (rol) — mavjud t2_shaxs_yonalish_saqla_v1.
-- Ruxsat bazada: actor faol; modul yozish — faqat o'zi egasi bo'lgan shaxsiy joy. Pul arifmetikasi YO'Q. Faqat service_role. BEGIN/COMMIT yo'q.
set local statement_timeout = '120s';

create or replace function public.t2_ish_joyi_shaxsiy_stol_v1(p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $f$
declare v_sh public.t2_kompaniya; v_tash jsonb; v_takl jsonb; v_mod jsonb := '[]'::jsonb; v_yon jsonb;
begin
  if p_actor_id is null or not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  select * into v_sh from public.t2_kompaniya where shaxsiy_egasi_id = p_actor_id and faol;
  select coalesce(jsonb_agg(jsonb_build_object('kompaniya_id', k.id, 'nom', k.nom, 'rol', a.rol) order by k.nom, k.id), '[]'::jsonb)
    into v_tash
    from public.t2_azolik a join public.t2_kompaniya k on k.id = a.kompaniya_id
   where a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and k.faol and k.turi <> 'shaxsiy' and k.shaxsiy_egasi_id is null;
  v_takl := coalesce(public.t2_kompaniya_taklif_royxat_v1(p_actor_id) -> 'royxat', '[]'::jsonb);
  if v_sh.id is not null then
    v_mod := coalesce(public.t2_modul_holat_v1(v_sh.id, p_actor_id) -> 'modullar', '[]'::jsonb);
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('yonalish', y.yonalish, 'hudud', y.hudud, 'ochiq', y.ochiq) order by y.yonalish), '[]'::jsonb)
    into v_yon from public.t2_shaxs_yonalish y where y.foydalanuvchi_id = p_actor_id and y.holat = 'faol';
  return jsonb_build_object('ok', true,
    'shaxsiy', case when v_sh.id is null then null else jsonb_build_object('kompaniya_id', v_sh.id, 'nom', v_sh.nom) end,
    'shaxsiy_yoq', v_sh.id is null,
    'tashkilotlar', v_tash,
    'kompaniyasiz', jsonb_array_length(v_tash) = 0,
    'tavsiya_ish_joyi_id', case when jsonb_array_length(v_tash) = 0 then v_sh.id end,
    'kelgan_takliflar', v_takl,
    'modullar', v_mod,
    'yonalishlar', v_yon);
end $f$;

create or replace function public.t2_ish_joyi_shaxsiy_modul_v1(p_actor_id bigint, p_modul text, p_holat text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_kid bigint; v_ver integer;
begin
  if p_actor_id is null or not public._t2_actor_faol_v1(p_actor_id) then return jsonb_build_object('ok', false, 'code', 'ACTOR_NOT_FOUND'); end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_holat is null or p_holat not in ('on', 'off') then return jsonb_build_object('ok', false, 'code', 'HOLAT'); end if;
  select id into v_kid from public.t2_kompaniya where shaxsiy_egasi_id = p_actor_id and faol;
  if v_kid is null then return jsonb_build_object('ok', false, 'code', 'SHAXSIY_YOQ'); end if;
  if not exists (select 1 from public.t2_capability where kod = p_modul and turi = 'module') then
    return jsonb_build_object('ok', false, 'code', 'MODUL_YOQ');
  end if;
  select coalesce((e ->> 'versiya')::integer, 0) into v_ver from public.t2_capability_effective_v1(p_modul, v_kid, null) e;
  return public.t2_capability_override_set_v1(p_actor_id, p_modul, 'company', v_kid, p_holat, 'shaxsiy ish joyi: modul tanlovi', coalesce(v_ver, 0), p_operation_id);
end $f$;

comment on function public.t2_ish_joyi_shaxsiy_stol_v1(bigint) is
  'versiya: texnik. Kirishdan keyingi stol: shaxsiy ish joyi + (ixtiyoriy) tashkilotlar + kelgan takliflar + modullar + yo''nalishlar. Kompaniyasiz odam shaxsiy joyga tushadi.';
comment on function public.t2_ish_joyi_shaxsiy_modul_v1(bigint,text,text,uuid) is
  'versiya: texnik. Odam o''z shaxsiy ish joyidagi modulni yoqadi/o''chiradi (mavjud t2_capability_override_set_v1 orqali); boshqa joy uchun ishlamaydi.';

do $$ declare f text; begin
  foreach f in array array[
    'public.t2_ish_joyi_shaxsiy_stol_v1(bigint)',
    'public.t2_ish_joyi_shaxsiy_modul_v1(bigint,text,text,uuid)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
