-- Rollback of 20270212010700_t2_veb_seans_v1. Web sessions stay signed in (the edge treats a missing function as "no revocation list").
-- Refuses while a revoked session exists: dropping the table would silently re-open sessions the user had ended.
do $$ begin
  if to_regclass('public.t2_veb_seans') is not null and exists (select 1 from public.t2_veb_seans where bekor is not null and tugaydi > floor(extract(epoch from clock_timestamp()) * 1000)) then
    raise exception 'VEB_SEANS_ROLLBACK_NONEMPTY';
  end if;
end $$;
drop function if exists public.t2_veb_seans_boshqalar_bekor_v1(bigint,text,uuid);
drop function if exists public.t2_veb_seans_bekor_v1(bigint,text,uuid,uuid);
drop function if exists public.t2_veb_seans_royxat_v1(bigint,text);
drop function if exists public.t2_veb_seans_holat_v1(bigint,text,text,text,bigint,bigint);
drop table if exists public.t2_veb_seans;
