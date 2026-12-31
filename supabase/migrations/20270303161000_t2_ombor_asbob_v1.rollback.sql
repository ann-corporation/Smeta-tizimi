-- 20270303161000 ni qaytarish. Asbob yozuvi bo'lsa jadvallar O'CHIRILMAYDI (kimda nima borligi yo'qolmasin) - faqat funksiyalar olinadi.
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_ombor_asbob_yoz_v1(bigint, bigint, bigint, text, jsonb, uuid);
drop function if exists public.t2_ombor_asbob_royxat_v1(bigint, bigint, bigint, jsonb, integer, integer);
drop function if exists public.t2_ombor_asbob_kimda_v1(bigint, bigint, bigint);
drop function if exists public.t2_ombor_asbob_tarix_v1(bigint, bigint, bigint, bigint, bigint, integer, integer);
drop function if exists public.t2_ombor_asbob_kadr_v1(bigint, bigint, bigint);
do $$ begin
  if to_regclass('public.t2_ombor_asbob_harakat') is not null then execute 'drop function if exists public._t2_ombor_asbob_harakat_json_v1(public.t2_ombor_asbob_harakat)'; end if;
end $$;
drop function if exists public._t2_ombor_asbob_niqob_v1(jsonb, boolean, bigint[], bigint[]);
drop function if exists public._t2_ombor_asbob_doira_v1(bigint, bigint);
drop function if exists public._t2_ombor_asbob_shaxs_v1(bigint, bigint);
drop function if exists public._t2_ombor_asbob_yozadi_v1(bigint, bigint);
drop function if exists public._t2_ombor_asbob_ozim_v1(bigint, bigint);
drop function if exists public._t2_ombor_asbob_yopiq_v1(bigint);
drop function if exists public._t2_ombor_asbob_manfiy_v1(bigint);
drop function if exists public._t2_ombor_asbob_qolida_v1(bigint, bigint, bigint);
drop function if exists public._t2_ombor_asbob_satr_v1(bigint[]);
drop function if exists public._t2_ombor_asbob_son_v1(jsonb, text);
do $$
declare v_bor boolean := false;
begin
  if to_regclass('public.t2_ombor_asbob') is not null then
    execute 'select exists (select 1 from public.t2_ombor_asbob) or exists (select 1 from public.t2_ombor_asbob_harakat) or exists (select 1 from public.t2_ombor_asbob_operatsiya)' into v_bor;
    if not v_bor then execute 'drop table public.t2_ombor_asbob_harakat, public.t2_ombor_asbob_operatsiya, public.t2_ombor_asbob'; end if;
  end if;
end $$;
commit;
