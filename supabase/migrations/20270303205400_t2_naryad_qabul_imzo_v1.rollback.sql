-- 20270303205400 qaytarish: naryad qabuli yana imzosiz ham o'tadi. Qo'yilgan imzolar qoladi.
begin;
set local lock_timeout = '3s';
do $p$
declare f text; d text;
begin
  foreach f in array array['t2_naryad_yoz_v1(bigint,bigint,uuid,text,bigint,integer,jsonb)', 't2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text,integer)', 't2_maydon_ol_v1(bigint,bigint,text,jsonb)'] loop
    d := regexp_replace(pg_get_functiondef(('public.' || f)::regprocedure), '/\*NQI\*/.*?/\*/NQI\*/', '', 'g');
    if position('NQI' in d) > 0 then raise exception 'rollback: NQI yamog''i qoldi: %', f; end if;
    d := replace(d, 'p_izoh text, p_versiya integer DEFAULT NULL::integer)', 'p_izoh text)');
    execute d;
  end loop;
  drop function if exists public.t2_maydon_naryad_imzo_v1(bigint, bigint, uuid, bigint, text, text, integer);
  revoke all on function public.t2_maydon_naryad_imzo_v1(bigint, bigint, uuid, bigint, text, text) from public, anon, authenticated;
  grant execute on function public.t2_maydon_naryad_imzo_v1(bigint, bigint, uuid, bigint, text, text) to service_role;
end $p$;
drop function if exists public._t2_naryad_qabul_tosiq_v1(bigint, bigint, jsonb);
drop function if exists public._t2_naryad_imzo_biriksiz_v1(bigint, text);
drop function if exists public._t2_naryad_imzo_yaroqli_v1(bigint, text);
drop function if exists public._t2_naryad_brigadir_egasi_v1(bigint);
drop function if exists public._t2_naryad_imzo_kerak_v1(bigint, text);
drop function if exists public._t2_naryad_imzo_roli_v1(text);
alter table public.t2_naryad_qator drop column if exists narx_qulf;
commit;
