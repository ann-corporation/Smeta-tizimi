-- Rollback 20270303220000: funksiyalar o'chadi. Jadvallar faqat bo'sh bo'lsa o'chadi (kiritilgan korrektirovka yo'qolmasin). Asl smeta, F-2 va qo'shimcha kelishuvlarga tegilmaydi.
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_f2_ogoh_v1(bigint, bigint, bigint, bigint, jsonb);
drop function if exists public._t2_akt_qator_yuk_v1(bigint, bigint[]);
drop function if exists public.t2_korrektirovka_yoz_v1(bigint, bigint, bigint, bigint, text, jsonb, integer, uuid);
drop function if exists public.t2_korrektirovka_ol_v1(bigint, bigint, bigint, bigint);
drop function if exists public._t2_shartnoma_qismlar_v1(bigint, bigint);
drop function if exists public.t2_korrektirovka_nomzod_v1(bigint, bigint, bigint);
drop function if exists public._t2_korrektirovka_qamrov_v1(bigint);
drop function if exists public._t2_korrektirovka_hajm_xato_v1(bigint);
drop function if exists public._t2_korrektirovka_hujjat_v1(bigint, bigint, bigint);
drop function if exists public._t2_korrektirovka_hisob_v1(bigint);
drop function if exists public._t2_korrektirovka_barg_v1(bigint);
do $$ begin
  if to_regclass('public.t2_korrektirovka') is null then return; end if;
  if exists (select 1 from public.t2_korrektirovka) then
    raise notice '20270303220000 rollback: korrektirovka yozuvlari bor - jadvallar saqlandi';
  else
    drop table public.t2_korrektirovka_amal, public.t2_korrektirovka_qator, public.t2_korrektirovka;
    drop function if exists public._t2_korrektirovka_qator_ochdi_v1(); -- jadval saqlansa trigger ham qoladi
  end if;
end $$;
notify pgrst, 'reload schema';
commit;
