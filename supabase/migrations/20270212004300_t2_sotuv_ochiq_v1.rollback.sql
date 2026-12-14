-- ROLLBACK 20270212004300_t2_sotuv_ochiq_v1: ochiq sahifa maydonlari, triggerlar va RPC lari olib tashlanadi.
-- Sotuv ma'lumotlari (birlik, mijoz, bitim) O'CHMAYDI; ochiq sahifa sozlamasi (slug, aloqa) o'chadi, so'rovlar (bitim bosqich 'lid') qoladi.
begin;
drop trigger if exists t2_sotuv_ochiq_birlik_ins on public.t2_sotuv_birlik;
drop trigger if exists t2_sotuv_ochiq_birlik_upd on public.t2_sotuv_birlik;
drop trigger if exists t2_sotuv_ochiq_birlik_del on public.t2_sotuv_birlik;
drop trigger if exists t2_sotuv_ochiq_plan_ins on public.t2_sotuv_planirovka;
drop trigger if exists t2_sotuv_ochiq_plan_upd on public.t2_sotuv_planirovka;
drop trigger if exists t2_sotuv_ochiq_plan_del on public.t2_sotuv_planirovka;
drop trigger if exists t2_sotuv_ochiq_loyiha_bu on public.t2_sotuv_loyiha;
drop function if exists public._t2_sotuv_ochiq_birlik_ins_v1();
drop function if exists public._t2_sotuv_ochiq_birlik_upd_v1();
drop function if exists public._t2_sotuv_ochiq_birlik_del_v1();
drop function if exists public._t2_sotuv_ochiq_plan_ins_v1();
drop function if exists public._t2_sotuv_ochiq_plan_upd_v1();
drop function if exists public._t2_sotuv_ochiq_plan_del_v1();
drop function if exists public._t2_sotuv_ochiq_loyiha_v1();
drop function if exists public._t2_sotuv_ochiq_bump_v1(bigint[], bigint[]);
drop function if exists public.t2_sotuv_ochiq_snapshot_v1(text);
drop function if exists public.t2_sotuv_ochiq_muhr_v1(text);
drop function if exists public.t2_sotuv_ochiq_slug_royxat_v1(bigint);
drop function if exists public.t2_sotuv_ochiq_lid_v1(text, jsonb, uuid);
drop function if exists public.t2_sotuv_ochiq_sozla_v1(bigint, bigint, bigint, jsonb, uuid);
do $o$ begin
  if to_regclass('public.t2_outbox_mavzu_ruxsat') is not null then delete from public.t2_outbox_mavzu_ruxsat where mavzu_naqsh = 'sotuv.lid'; end if;
end $o$;
drop index if exists public.t2_sotuv_loyiha_ochiq_slug_uq;
alter table public.t2_sotuv_loyiha drop constraint if exists t2_sotuv_loyiha_ochiq_chk;
alter table public.t2_sotuv_loyiha
  drop column if exists ochiq_slug, drop column if exists ochiq_yoqilgan, drop column if exists ochiq_nom,
  drop column if exists ochiq_tel, drop column if exists ochiq_telegram, drop column if exists ochiq_versiya;
commit;
