-- 20270220232000 qaytarish: PZT belgilari orasidagi yamoq va yordamchi funksiya olib tashlanadi. Ma'lumotga tegilmaydi.
begin;
set local lock_timeout = '3s';
do $p$
declare f text; d text;
begin
  foreach f in array array['public.t2_zayavka_tasdiq_v1(bigint,bigint,bigint,text,text,uuid)', 'public.t2_zayavka_navbatim_v1(bigint,bigint)', 'public.t2_kutilmoqda_v1(bigint,bigint,integer,integer,bigint)'] loop
    d := pg_get_functiondef(f::regprocedure);
    d := regexp_replace(d, '  /\*PZT-1\*/.*?/\*/PZT-1\*/\n', '');
    d := regexp_replace(d, '  /\*PZT-3\*/.*?/\*/PZT-3\*/\n', '');
    d := regexp_replace(d, '/\*PZT-([2456])\*/.*?/\*/PZT-\1\*/', '', 'g');
    if position('PZT-' in d) > 0 then raise exception 'rollback: PZT yamog''i qoldi (%)', f; end if;
    execute d;
  end loop;
end $p$;
drop function if exists public._t2_zayavka_dala_tasdiq_v1(bigint, bigint, bigint, text);
commit;
