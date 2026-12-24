-- 20270220230000 qaytarish: ZOB belgilari orasidagi ayirma va yangi funksiyalar olib tashlanadi. Berilgan yozuvlar bo'lsa jadval SAQLANADI (dalil o'chmaydi).
begin;
set local lock_timeout = '3s';
do $p$
declare f text; d text;
begin
  foreach f in array array['public.t2_zayavka_xarid_oldim_v1(bigint,bigint,bigint,numeric,numeric,numeric,text,bigint,text,text,uuid)', 'public.t2_zayavka_navbatim_v1(bigint,bigint)',
      'public.t2_ombor_harakat_royxat_v1(bigint,bigint,bigint,jsonb,integer,integer)', 'public.t2_sklad_markaziy_prixod_storno_v1(bigint,bigint,bigint,text,uuid)'] loop
    d := regexp_replace(pg_get_functiondef(f::regprocedure), '/\*ZOB-([1-5])\*/.*?/\*/ZOB-\1\*/', '', 'g');
    if position('ZOB-' in d) > 0 then raise exception 'rollback: ZOB yamog''i qoldi (%)', f; end if;
    execute d;
  end loop;
end $p$;
drop function if exists public.t2_ombor_zayavka_navbat_v1(bigint, bigint, bigint);
drop function if exists public.t2_ombor_zayavka_berdim_v1(bigint, bigint, bigint, bigint, text, text, numeric, text, uuid);
drop function if exists public._t2_zayavka_ombordan_v1(bigint);
drop function if exists public.t2_ombor_kirim_hujjat_v1(bigint, bigint, bigint, bigint, bigint[]);
drop function if exists public._t2_ombor_harakat_qoshimcha_v1(bigint);
do $p$
begin
  if to_regclass('public.t2_zayavka_ombor_berdim') is not null then
    if exists (select 1 from public.t2_zayavka_ombor_berdim) then raise notice 't2_zayavka_ombor_berdim: yozuv bor, jadval qoldirildi';
    else drop table public.t2_zayavka_ombor_berdim; end if;
  end if;
  if to_regclass('public.t2_ombor_kirim_hujjat') is not null then
    if exists (select 1 from public.t2_ombor_kirim_hujjat) then raise notice 't2_ombor_kirim_hujjat: yozuv bor, jadval qoldirildi';
    else drop table public.t2_ombor_kirim_hujjat; end if;
  end if;
end $p$;
commit;