-- Acceptance 20270303164200 (faqat o'qiydi). Aniq 8 qator qaytadi, har birida ok = true bo'lishi shart.
with f as (select p.oid, p.proname, p.prosecdef, p.proconfig, p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'public' and (p.proname like 't2\_shartnoma\_pretenziya\_%' or p.proname like '\_t2\_shartnoma\_pretenziya\_%')),
     j as (select c.oid, c.relrowsecurity from pg_class c join pg_namespace n on n.oid = c.relnamespace
            where n.nspname = 'public' and c.relname in ('t2_shartnoma_pretenziya', 't2_shartnoma_pretenziya_dalil', 't2_shartnoma_pretenziya_tarix'))
select 'funksiyalar' as tekshiruv, count(*) = 15 and bool_and(prosecdef and proconfig is not null) as ok from f
union all
select 'faqat service_role', coalesce(bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute') and has_function_privilege('service_role', oid, 'execute')), false) from f
union all
select 'RLS yoqilgan', count(*) = 3 and bool_and(relrowsecurity) from j
union all
select 'jadvalga to''g''ridan yozilmaydi', coalesce(bool_and(not has_table_privilege('anon', oid, 'select') and not has_table_privilege('authenticated', oid, 'select') and not has_table_privilege('service_role', oid, 'insert, update, delete')), false) from j
union all
select 'kunlik eslatma ulangan', exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 't2_hujjat_eslatma_v1'
        and position('_t2_shartnoma_pretenziya_eslatma' in p.prosrc) > 0 and position('t2_hujjat_zanjir_qadam' in p.prosrc) > 0)
union all
-- document.read yetmaydi: uch o'qish RPC si umumiy qoidadan o'tadi
select 'o''qish ruxsati', count(*) = 3 and bool_and(position('_t2_shartnoma_pretenziya_oqiy(' in prosrc) > 0 and position('''document.read''' in prosrc) = 0) from f
 where proname in ('t2_shartnoma_pretenziya_royxat_v1', 't2_shartnoma_pretenziya_ol_v1', 't2_shartnoma_pretenziya_manba_v1')
union all
-- document.write ning o'zi yetmaydi (laborant, ekspert, loyihachi, mehnat muhofazasi): uch yozuvchi RPC ham torroq qoidadan o'tadi
select 'yozish ruxsati', count(*) = 3 and bool_and(position('_t2_shartnoma_pretenziya_yozadi(' in prosrc) > 0) from f
 where proname in ('t2_shartnoma_pretenziya_saqla_v1', 't2_shartnoma_pretenziya_holat_v1', 't2_shartnoma_pretenziya_dalil_v1')
union all
select 'summa QQS belgisi bilan', exists (select 1 from pg_constraint c where c.conrelid = to_regclass('public.t2_shartnoma_pretenziya') and c.conname = 't2_shartnoma_pretenziya_qqs_ck')
        and to_regprocedure('public.t2_shartnoma_pretenziya_summa_v1(bigint,bigint,bigint,text,numeric,text,text,text,integer,uuid)') is not null;
