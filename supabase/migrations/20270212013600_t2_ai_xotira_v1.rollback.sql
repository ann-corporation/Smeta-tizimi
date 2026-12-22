-- Rollback: 20270212013600_t2_ai_xotira_v1. Obyekt doirasidagi xotira yozuvlari o'chadi (boshqa doiraga ko'chirib bo'lmaydi — aralashmasin);
-- foydalanuvchi/kompaniya yozuvlari qoladi, yangi ustunlar olib tashlanadi. Hujjatlar, summalar va F2 ga ta'sir qilmaydi.
set local statement_timeout = '60s';
drop function if exists public.t2_ai_xotira_ochir_v1(bigint, bigint, bigint, text);
drop function if exists public.t2_ai_xotira_yoz_v1(bigint, bigint, text, bigint, text, bigint, text, text, jsonb, text);
drop function if exists public.t2_ai_xotira_royxat_v1(bigint, bigint, bigint, text);
drop function if exists public._t2_ai_xotira_qator(public.t2_agent_xotira, bigint, text);
drop function if exists public._t2_ai_xotira_maxfiy(text);
drop table if exists public.t2_ai_xotira_amal;

-- t2_smeta_xotira_v1 — 20261106440000 dagi asl ta'rif (obyekt_id ustuni olib tashlanishidan OLDIN qaytariladi).
create or replace function public.t2_smeta_xotira_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare g jsonb;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not (g->>'ok')::boolean then return g; end if;
  return jsonb_build_object('ok', true,
    'tizim', coalesce((select jsonb_agg(jsonb_build_object('kalit', kalit, 'mazmun', mazmun, 'yangilandi', yangilandi) order by yangilandi desc)
      from (select * from t2_agent_xotira where kompaniya_id is null and foydalanuvchi_id is null and kalit like 'smeta.%' order by yangilandi desc limit 60) z), '[]'),
    'kompaniya', coalesce((select jsonb_agg(jsonb_build_object('kalit', kalit, 'mazmun', mazmun, 'yangilandi', yangilandi) order by yangilandi desc)
      from (select * from t2_agent_xotira where kompaniya_id = p_kompaniya_id and foydalanuvchi_id is null and kalit like 'smeta.%' order by yangilandi desc limit 60) z), '[]'),
    'foydalanuvchi', coalesce((select jsonb_agg(jsonb_build_object('kalit', kalit, 'mazmun', mazmun, 'yangilandi', yangilandi) order by yangilandi desc)
      from (select * from t2_agent_xotira where kompaniya_id = p_kompaniya_id and foydalanuvchi_id = p_actor_id and kalit like 'smeta.%' order by yangilandi desc limit 60) z), '[]'),
    'superadmin', public.t2_platforma_superadmin(p_actor_id));
end $$;
revoke all on function public.t2_smeta_xotira_v1(bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_smeta_xotira_v1(bigint, bigint) to service_role;

delete from public.t2_agent_xotira where obyekt_id is not null;
drop index if exists public.t2_agent_xotira_obyekt_ix;
alter table public.t2_agent_xotira drop constraint if exists t2_agent_xotira_havola_chk;
alter table public.t2_agent_xotira drop constraint if exists t2_agent_xotira_obyekt_chk;
alter table public.t2_agent_xotira drop constraint if exists t2_agent_xotira_tur_chk;
alter table public.t2_agent_xotira drop column if exists operation_id;
alter table public.t2_agent_xotira drop column if exists muallif_id;
alter table public.t2_agent_xotira drop column if exists havola;
alter table public.t2_agent_xotira drop column if exists tur;
alter table public.t2_agent_xotira drop column if exists obyekt_id;
-- RLS t2_agent_xotira da qoldiriladi: jadval faqat service_role orqali o'qiladi (siyosatsiz RLS = mijozga yopiq), eski holatga zarar yo'q.
