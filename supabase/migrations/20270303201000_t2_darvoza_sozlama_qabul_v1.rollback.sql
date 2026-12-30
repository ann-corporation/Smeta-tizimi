-- Rollback: 20270303201000_t2_darvoza_sozlama_qabul_v1. Sozlama yozilgan bo'lsa TO'XTAYDI (ma'lumot yo'qolmaydi). Darvoza jurnali va ombor yozuvlariga tegmaydi.
begin;
do $$ declare n bigint; begin
  if to_regclass('public.t2_dv_sozlama') is not null then select count(*) into n from public.t2_dv_sozlama; if n > 0 then raise exception 'ROLLBACK_BLOCKED: % aylanish sozlamasi bor', n; end if; end if;
end $$;
drop function if exists public.t2_dv_qabul_v1(bigint, bigint, jsonb);
drop function if exists public._t2_dv_kirim_tirik_v1(bigint, bigint);
drop function if exists public._t2_dv_qabul_op_v1(uuid, integer);
drop function if exists public.t2_dv_holat_v2(bigint, bigint, jsonb);
drop function if exists public.t2_dv_sozlama_yoz_v1(bigint, bigint, uuid, jsonb);
drop function if exists public._t2_dv_aylanma_v1(bigint);
drop table if exists public.t2_dv_sozlama;
-- Avvalgi tana (20270220100000).
create or replace function public._t2_dv_raqam_v1(p text) returns text language sql immutable set search_path = public, pg_temp as $$
  select nullif(upper(regexp_replace(coalesce(p, ''), '[^0-9A-Za-zА-Яа-яЁёЎўҚқҒғҲҳ]', '', 'g')), '') $$;
commit;
