-- Jarvis superadmin global rejimi (kompaniya_id = null) suhbatlari ham jurnalga (audit izi) yoziladi (egasi 2026-12-03).
-- Ruxsat: t2_agent_scope_guard_v1 null kompaniyada faqat t2_platforma_superadmin(actor) bo'lsa ok qaytaradi.
-- Kompaniya ro'yxatlari (t2_agent_jurnal_royxat_v1) kompaniya bo'yicha filtrlaydi — global yozuvlar ularda ko'rinmaydi.
-- Migratsiyada o'z begin/commit YO'Q.

alter table public.t2_agent_jurnal alter column kompaniya_id drop not null;

create or replace function public.t2_agent_jurnal_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sessiya uuid, p_profil text, p_rol text, p_tur text, p_savol text, p_javob text, p_qadamlar jsonb, p_toifalar text[], p_model text, p_kirish integer, p_chiqish integer, p_ms integer, p_rad boolean)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare g jsonb; v_id bigint;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not (g->>'ok')::boolean then return g; end if;
  if p_tur not in ('savol','rad','salom','xato') then return jsonb_build_object('ok', false, 'code', 'JURNAL_INVALID'); end if;
  insert into t2_agent_jurnal (sessiya, kompaniya_id, actor_id, profil_kod, rol, tur, savol, javob, qadamlar, toifalar, model, kirish_token, chiqish_token, ms, rad)
  values (coalesce(p_sessiya, gen_random_uuid()), p_kompaniya_id, p_actor_id, left(p_profil, 40), left(p_rol, 30), p_tur, left(p_savol, 600), left(p_javob, 2000),
          case when jsonb_typeof(p_qadamlar) = 'array' and length(p_qadamlar::text) <= 8000 then p_qadamlar else '[]'::jsonb end,
          coalesce(p_toifalar, '{}'), left(p_model, 120), greatest(coalesce(p_kirish, 0), 0), greatest(coalesce(p_chiqish, 0), 0), p_ms, coalesce(p_rad, false)) returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $function$;
