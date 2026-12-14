-- Rollback: SINOV-BONUS-HIMOYA-20261215. Darvoza va triggerlar olinadi (bonus yana avvalgidek avtomatik beriladi). Berilgan bonuslar/daftar tegilmaydi (clawback yoq).
-- Ushlab turilgan (kutish) yozuvlar jadvallar bilan birga o'chadi: ularga bonus berilmagan edi. Telefon_manba='gateway' qatorlari bo'lsa cheklov kengaytirilgan holda QOLADI (tasdiq yo'qolmasin).
drop trigger if exists t2_sinov_bonus_a_darvoza on public.t2_token_harakat;
drop trigger if exists t2_ozi_royxat_sinov_ip on public.t2_ozi_royxat_log;
drop function if exists public._t2_token_sinov_darvoza_trg();
drop function if exists public._t2_token_sinov_ip_trg();
drop function if exists public.t2_token_sinov_amal_v1(bigint, bigint, text, text, uuid);
drop function if exists public.t2_token_sinov_shubhali_royxat_v1(bigint, integer);
drop function if exists public.t2_token_sinov_sozlama_saqla_v1(bigint, text, numeric, uuid);
drop function if exists public.t2_token_sinov_holat_v1(bigint);
drop function if exists public.t2_telefon_gateway_tasdiqla_v1(bigint, bigint);
drop function if exists public.t2_telefon_gateway_kod_v1(bigint);
drop function if exists public.t2_telefon_gateway_yozuv_v1(bigint, text, text, text);
drop function if exists public.t2_telefon_gateway_boshla_v1(bigint, text, text, uuid);
drop function if exists public._t2_token_sinov_chiqar_v1(bigint, boolean, bigint);
drop function if exists public._t2_token_sinov_ruxsat_v1(bigint);
drop function if exists public._t2_token_sinov_ip_shubha_v1(bigint);
drop function if exists public._t2_token_sinov_tel_v1(bigint);
drop function if exists public._t2_token_sinov_audit_v1(text, bigint, bigint, text, bigint, jsonb, uuid);
drop function if exists public._t2_token_sinov_s_v1(text);
drop table if exists public.t2_telefon_gateway_log;
drop table if exists public.t2_token_sinov_kutish;
drop table if exists public.t2_token_sinov_telefon;
drop table if exists public.t2_token_sinov_sozlama;
drop table if exists public.t2_token_sinov_audit;
do $$ begin
  if not exists (select 1 from public.t2_foydalanuvchi where telefon_manba = 'gateway') then
    alter table public.t2_foydalanuvchi drop constraint if exists t2_foydalanuvchi_telefon_manba_chk;
    alter table public.t2_foydalanuvchi add constraint t2_foydalanuvchi_telefon_manba_chk check (telefon_manba is null or telefon_manba in ('admin', 'telegram'));
  end if;
end $$;
notify pgrst, 'reload schema';

do $$
begin
  if to_regclass('public.t2_arxiv_siyosat') is not null then
    delete from public.t2_arxiv_siyosat where jadval in ('t2_token_sinov_audit', 't2_telefon_gateway_log');
  end if;
end $$;
