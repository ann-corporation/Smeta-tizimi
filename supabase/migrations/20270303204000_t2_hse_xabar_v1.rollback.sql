-- 20270303204000 qaytarish. Yozuv bo'lsa to'xtaydi: xavf xabarlariga berilgan javob va ishchi xabarlari jimgina o'chirilmaydi.
begin;
set local lock_timeout = '3s';
do $$ begin
  if (to_regclass('public.t2_hse_xabar') is not null and exists (select 1 from public.t2_hse_xabar))
     or (to_regclass('public.t2_hse_hodisa_foto') is not null and exists (select 1 from public.t2_hse_hodisa_foto))
     or (to_regclass('public.t2_hr_kun_xabar') is not null and exists (select 1 from public.t2_hr_kun_xabar)) then
    raise exception 'HSE_XABAR_ROLLBACK_NONEMPTY: avval yozuvlarni saqlab oling';
  end if;
end $$;
drop function if exists public.t2_hse_xabarlar_v1(bigint, bigint, bigint);
drop function if exists public.t2_hse_xabar_yoz_v1(bigint, bigint, uuid, bigint, text, text, jsonb);
drop function if exists public.t2_hse_hodisa_foto_v1(bigint, bigint, uuid, bigint, bigint);
drop function if exists public.t2_ishchi_xabarlarim_v1(bigint, bigint, jsonb);
drop function if exists public.t2_ishchi_kun_xato_v1(bigint, bigint, uuid, jsonb);
drop function if exists public.t2_hr_kun_xabarlar_v1(bigint, bigint, jsonb);
drop function if exists public.t2_hr_kun_xabar_yop_v1(bigint, bigint, uuid, jsonb);
drop function if exists public._t2_hr_kun_xabar_ok_v1(bigint, bigint, bigint);
drop function if exists public._t2_hse_hodisa_ochiq_v1(bigint, bigint, bigint);
drop function if exists public._t2_hse_shaxsiy_v1(bigint, bigint);
drop function if exists public._t2_hse_boshqaruv_v1(bigint, bigint);
drop index if exists public.t2_dv_yozuv_hodisa_idx;
drop table if exists public.t2_hse_hodisa_foto;
drop table if exists public.t2_hse_xabar;
drop table if exists public.t2_hr_kun_xabar;
commit;
