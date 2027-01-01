-- 20270303205000 qaytarish: faqat MYD belgilar orasidagi yamoq olib tashlanadi. Ma'lumotga tegilmaydi: imzo jadvalidagi `mazmun` ustuni qoladi.
begin;
set local lock_timeout = '3s';
do $p$
declare f text; d text;
begin
  foreach f in array array['t2_naryad_usta_bajarildi_v1(bigint,bigint,uuid,bigint,integer,jsonb,boolean,text)', 't2_naryad_ol_v1(bigint,bigint,text,jsonb)', 't2_maydon_ol_v1(bigint,bigint,text,jsonb)', 't2_fakt_yoz_v2(bigint,date,jsonb,bigint,uuid,text,text,text)', 't2_zayavka_sorov_v1(bigint,bigint,bigint,text,numeric,text,date,text,uuid)', 't2_naryad_yoz_v1(bigint,bigint,uuid,text,bigint,integer,jsonb)', 't2_m29_bajar_v2(bigint,bigint,bigint,text,jsonb,uuid,boolean,boolean)', 't2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text)', 't2_addrepl_execute_v1(jsonb)', 't2_fakt_smetadan_tashqari_v1(bigint,bigint,bigint,text,bigint,bigint,text,text,text,numeric,date,text,jsonb,bigint,boolean,uuid,integer)'] loop
    d := regexp_replace(pg_get_functiondef(('public.' || f)::regprocedure), '/\*MYD\*/.*?/\*/MYD\*/', '', 'g');
    if position('MYD' in d) > 0 then raise exception 'rollback: MYD yamog''i qoldi: %', f; end if;
    execute d;
  end loop;
end $p$;
drop function if exists public._t2_maydon_begona_obyekt_v1(bigint, bigint, bigint);
drop function if exists public._t2_naryad_mazmun_v1(bigint);
commit;
