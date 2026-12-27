-- 20270301230000 tekshiruvi: faqat o'qiydi; har qator ok = true bo'lishi kerak (4 qator).
with f as (
  select p.oid, p.prosrc from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
)
select 'public funksiyalarida 40001 ko''tarilmaydi' as tekshiruv,
       count(*) filter (where prosrc ~* '(errcode\s*=\s*''(40001|serialization_failure)''|raise\s+(exception\s+)?(sqlstate\s+''40001''|serialization_failure))') = 0 as ok from f
union all
select 'zayavka o''tishi PT409 ko''taradi', coalesce(bool_and(prosrc ~* 'errcode\s*=\s*''PT409'''), false) from f
 where oid = to_regprocedure('public.t2_procurement_request_transition(bigint,bigint,integer,text,uuid,text,numeric)')
union all
select 'PT409 li funksiyalar bor (kamida zayavka o''tishi)', count(*) filter (where prosrc ~* 'errcode\s*=\s*''PT409''') >= 1 from f
union all
select 'anon/authenticated zayavka o''tishini chaqira olmaydi, service_role chaqiradi',
       coalesce(bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute') and has_function_privilege('service_role', oid, 'execute')), false) from f
 where oid = to_regprocedure('public.t2_procurement_request_transition(bigint,bigint,integer,text,uuid,text,numeric)');
