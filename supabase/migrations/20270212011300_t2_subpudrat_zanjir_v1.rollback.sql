-- Rollback of 20270212011300_t2_subpudrat_zanjir_v1. Mavjud bir darajali subpudrat o'zgarishsiz qoladi.
-- Pastki (2+ daraja) topshiriq bor bo'lsa RAD etadi: ustunni o'chirish zanjirni jim yo'qotadi va eski qator indeksi buziladi.
do $$ begin
  if exists (select 1 from public.t2_sub_topshiriq where ota_topshiriq_id is not null) then
    raise exception 'SUB_ZANJIR_ROLLBACK_NONEMPTY: pastki topshiriqlar bor - avval ularni yoping';
  end if;
end $$;
do $$ begin
  if to_regclass('public.t2_bitim') is not null then drop trigger if exists t2_bitim_ota_qorovul on public.t2_bitim; end if;
end $$;
drop trigger if exists t2_sub_zanjir_qabul_qorovul on public.t2_sub_akt;
drop trigger if exists t2_sub_zanjir_qorovul on public.t2_sub_topshiriq;
drop function if exists public.t2_sub_zanjir_v1(bigint, bigint, bigint);
drop function if exists public._t2_sub_zanjir_bogin(public.t2_sub_topshiriq, bigint);
drop function if exists public._t2_sub_zanjir_yuqori_ochiq(bigint, bigint);
drop function if exists public._t2_bitim_ota_qorovul();
drop function if exists public._t2_sub_zanjir_qabul_qorovul();
drop function if exists public._t2_sub_zanjir_qorovul();
drop function if exists public._t2_sub_zanjir_daraja(bigint);
drop function if exists public._t2_sub_zanjir_max_daraja();
create unique index if not exists t2_sub_topshiriq_qator_faol_uq on public.t2_sub_topshiriq (qator_id) where holat = 'faol';
drop index if exists public.t2_sub_topshiriq_ota_sub_faol_uq;
drop index if exists public.t2_sub_topshiriq_qator_ildiz_faol_uq;
drop index if exists public.t2_sub_topshiriq_ota_idx;
alter table public.t2_sub_topshiriq drop column if exists ota_topshiriq_id;
