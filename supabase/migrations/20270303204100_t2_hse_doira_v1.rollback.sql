-- 20270303204100 qaytarish: faqat HSD belgilar orasidagi yamoq olib tashlanadi, ta'rifning qolgan qismi o'zgarmaydi. Ma'lumotga tegilmaydi.
begin;
set local lock_timeout = '3s';
do $p$
declare f text; d text;
begin
  foreach f in array array['t2_hr_hse_royxat_v1(bigint,bigint,bigint)', 't2_hr_hse_instruktaj_yoz_v1(bigint,bigint,uuid,bigint,text,date,text,text,bigint[])', 't2_hr_hse_instruktaj_bekor_v1(bigint,bigint,uuid,bigint,text)',
    't2_hse_kengaytma_v1(bigint,bigint,bigint,text)', 't2_hse_naryad_yoz_v1(bigint,bigint,uuid,bigint,text,text,text,text,date,date,text,text,text,jsonb,bigint[],text)',
    't2_hse_naryad_amal_v1(bigint,bigint,uuid,bigint,text,date,text,bigint[],boolean[])', 't2_hse_siz_yoz_v1(bigint,bigint,uuid,bigint,date,jsonb,boolean)',
    't2_hse_guvohnoma_yoz_v1(bigint,bigint,uuid,bigint,text,text,date,date,integer,text)', 't2_hse_hodisa_yoz_v1(bigint,bigint,uuid,bigint,integer,jsonb)',
    't2_hse_chora_yoz_v1(bigint,bigint,uuid,bigint,jsonb)', 't2_hse_bekor_v1(bigint,bigint,uuid,text,bigint,text)'] loop
    d := regexp_replace(pg_get_functiondef(('public.' || f)::regprocedure), ' ??/\*HSD\*/.*?/\*/HSD\*/', '', 'g');
    if position('HSD' in d) > 0 then raise exception 'rollback: HSD yamog''i qoldi: %', f; end if;
    execute d;
  end loop;
end $p$;
drop function if exists public._t2_hse_kadr_doira_v1(bigint, bigint, bigint);
drop function if exists public._t2_hse_doira_v1(bigint, bigint);
commit;
