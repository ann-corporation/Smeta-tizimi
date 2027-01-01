-- ROLLBACK: 20270304110200_t2_tr_shina_v1. Yozuv bo'lsa jadvallar qoladi (ma'lumot o'chmaydi).
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_tr_shina_ol_v1(bigint, bigint, text, jsonb);
drop function if exists public.t2_tr_shina_yoz_v1(bigint, bigint, uuid, jsonb);
drop function if exists public._t2_tr_shina_chiqim_v1(bigint, bigint, bigint);
do $rb$
declare v_bor boolean := false;
begin
  if to_regclass('public.t2_tr_shina') is not null then
    execute 'select exists (select 1 from public.t2_tr_shina)' into v_bor;
    if v_bor then raise notice 'shina jadvallari qoldirildi: yozuvlar bor';
    else drop table if exists public.t2_tr_shina_joy; drop table public.t2_tr_shina; end if;
  end if;
end $rb$;
commit;
