-- 20270303200000 qaytarish: faqat DD belgilari orasidagi yamoqlar olib tashlanadi, ta'riflarning qolgan qismi o'zgarmaydi. Ma'lumotga tegilmaydi.
begin;
set local lock_timeout = '3s';
do $p$
declare d text; f text;
begin
  foreach f in array array['public.t2_usta_fakt_qoralama_v1(bigint,bigint,bigint,date,jsonb,text,bigint,uuid)', 'public.t2_usta_zayavka_v1(bigint,bigint,bigint,text,numeric,text,date,text,uuid)',
    'public.t2_hr_oy_v1(bigint,bigint,text)', 'public.t2_hr_xodimlar_v1(bigint,bigint)', 'public.t2_hr_tabel_saqla_v1(bigint,bigint,text,jsonb,uuid)',
    'public.t2_hr_tuzatma_saqla_v1(bigint,bigint,jsonb,integer,uuid)'] loop
    d := regexp_replace(pg_get_functiondef(f::regprocedure), ' */\*DD-(\d)\*/.*?/\*/DD-\1\*/\n', '', 'g');
    if position('DD-' in d) > 0 then raise exception 'rollback: DD yamog''i qoldi: %', f; end if;
    execute d;
  end loop;
end $p$;
drop function if exists public._t2_hr_toraygan_v1(bigint, bigint);
drop function if exists public._t2_hr_kadr_doira_v1(bigint, bigint, bigint);
commit;
