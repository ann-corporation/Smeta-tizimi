-- Rollback 20270212004210: bot fakt/navbat funksiyalari olib tashlanadi; monitor holati funksiyasi eski (AI ishchilar) ta'rifiga qaytadi.
create or replace function public.t2_ai_ishchi_holat_v1()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true,
    'yoqilgan', (select count(*) from t2_ai_sozlama where yoqilgan),
    'ish_24s', (select count(*) from t2_ai_ish where yaratildi > now() - interval '24 hours'),
    'xato_24s', (select count(*) from t2_ai_ish where yaratildi > now() - interval '24 hours' and holat in ('xato', 'limit')))
$$;
revoke all on function public.t2_ai_ishchi_holat_v1() from public, anon, authenticated;
grant execute on function public.t2_ai_ishchi_holat_v1() to service_role;

drop function if exists public.t2_bot_yuborildi_v1(bigint, boolean, boolean);
drop function if exists public.t2_bot_ish_v1(bigint, text);
drop function if exists public.t2_bot_navbat_v1(integer, bigint);
drop function if exists public._t2_bot_ombor_v1(bigint);
drop function if exists public._t2_bot_f2_v1(bigint);
drop function if exists public._t2_bot_ombor_kesh_v1(bigint);
drop function if exists public._t2_bot_f2_kesh_v1(bigint);
drop function if exists public._t2_bot_kutilmoqda_v1(bigint);
