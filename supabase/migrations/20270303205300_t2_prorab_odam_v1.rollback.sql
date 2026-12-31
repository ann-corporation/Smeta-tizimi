-- 20270303205300 qaytarish: prorab yo'li yopiladi. Prorab biriktirgan odamlar obyektida QOLADI (ishi to'xtab qolmasin), ularni rahbar o'z yo'li bilan chiqaradi.
begin;
set local lock_timeout = '3s';
do $p$
declare d text := regexp_replace(pg_get_functiondef('public.t2_maydon_ol_v1(bigint,bigint,text,jsonb)'::regprocedure), '/\*POB\*/.*?/\*/POB\*/', '', 'g');
begin
  if position('POB' in d) > 0 then raise exception 'rollback: POB yamog''i qoldi'; end if;
  execute d;
end $p$;
drop function if exists public.t2_obyekt_odam_biriktir_v1(bigint, bigint, uuid, bigint, bigint, boolean);
drop function if exists public._t2_obyekt_dala_odamlari_v1(bigint, bigint, bigint);
drop function if exists public._t2_obyekt_dala_odami_v1(bigint, bigint);
drop function if exists public._t2_obyekt_prorabniki_v1(bigint, bigint, bigint);
drop function if exists public._t2_obyekt_prorab_yozgani_v1(bigint, uuid);
drop function if exists public._t2_obyekt_prorabmi_v1(bigint, bigint);
commit;
