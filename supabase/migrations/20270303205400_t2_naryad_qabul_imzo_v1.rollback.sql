-- 20270303205400 qaytarish: naryad qabuli yana imzosiz ham o'tadi. Qo'yilgan imzolar qoladi.
begin;
set local lock_timeout = '3s';
do $p$
declare f text; d text;
begin
  foreach f in array array['t2_naryad_yoz_v1(bigint,bigint,uuid,text,bigint,integer,jsonb)', 't2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text)', 't2_maydon_ol_v1(bigint,bigint,text,jsonb)'] loop
    d := regexp_replace(pg_get_functiondef(('public.' || f)::regprocedure), '/\*NQI\*/.*?/\*/NQI\*/', '', 'g');
    if position('NQI' in d) > 0 then raise exception 'rollback: NQI yamog''i qoldi: %', f; end if;
    execute d;
  end loop;
end $p$;
drop function if exists public._t2_naryad_qabul_tosiq_v1(bigint, jsonb);
drop function if exists public._t2_naryad_imzo_yaroqli_v1(bigint, text);
drop function if exists public._t2_naryad_imzo_kerak_v1(bigint, text);
drop function if exists public._t2_naryad_imzo_roli_v1(text);
commit;
