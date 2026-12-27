-- Rollback: 20270302110000. Qo'shimcha kelishuv qabul qilingan yoki xarajat bahosi kiritilgan bo'lsa rad (ma'lumot yo'qolmasin).
begin;
set local lock_timeout = '5s';
do $g$ begin
  if exists (select 1 from public.t2_sub_qamrov where bp_xarajat is not null)
     or exists (select 1 from public.t2_sub_qamrov_versiya v join public.t2_sub_qamrov m on m.id = v.qamrov_id
                 where m.holat = 'imzolangan' and v.raqam > (select min(x.raqam) from public.t2_sub_qamrov_versiya x where x.qamrov_id = m.id and x.holat = 'qabul')) then
    raise exception 'SUB_QK_ROLLBACK_NONEMPTY';
  end if;
end $g$;
drop trigger if exists t2_sub_oyna_fakt_chegara_trg on public.t2_akt_qator;
drop function if exists public._t2_sub_oyna_fakt_chegara_v1();
drop function if exists public.t2_sub_qamrov_shartnoma_v1(bigint, bigint, bigint, bigint);
drop function if exists public.t2_sub_qamrov_xarajat_v1(bigint, bigint, bigint, numeric);
drop function if exists public.t2_sub_qamrov_muddat_v1(bigint, bigint, bigint, date);
drop function if exists public.t2_sub_qamrov_rekvizit_v1(bigint, bigint, bigint);
drop function if exists public.t2_sub_qamrov_hisob_kitob_v1(bigint, bigint, bigint);
drop function if exists public.t2_sub_qamrov_qk_javob_v1(bigint, bigint, bigint, integer, text, text);
drop function if exists public.t2_sub_qamrov_qk_yubor_v1(bigint, bigint, bigint, integer, jsonb, jsonb, text, uuid);
drop function if exists public.t2_smeta_sub_oyna_ozgartir_v1(bigint, bigint, jsonb, jsonb, jsonb, jsonb);
drop function if exists public._t2_bux_tolov_muddat_manba_yoz_v1(bigint, text, bigint, date, bigint);
drop function if exists public._t2_sub_qk_xato_v1(jsonb);
drop function if exists public._t2_sub_qk_tekshir_v1(bigint, jsonb);
alter table public.t2_sub_qamrov drop column if exists bp_xarajat;
commit;
