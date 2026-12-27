-- Acceptance 20270301210000 (faqat o'qish). Har qator ok = true bo'lishi kerak.
with f as (select pg_get_functiondef('public.t2_obyekt_yarat_v1(bigint,bigint,bigint,text,uuid)'::regprocedure) d)
select 'object.write majburiy tekshiruvi bor' as tekshiruv, d ~ 'perform\s+public\.t2_require_permission_v2\s*\([^;]*''object\.write''\s*\)' as ok from f
union all select 'rol sharti ruxsat bilan birga', d like '%and not public.t2_permission_allowed_v2(%''object.write'')%' from f
union all select 'rahbar oyna istisnosi saqlangan', d like '%_t2_sub_oyna_yarat_v1%' from f
union all select 'anon va authenticated chaqira olmaydi',
  not has_function_privilege('anon', 'public.t2_obyekt_yarat_v1(bigint,bigint,bigint,text,uuid)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_obyekt_yarat_v1(bigint,bigint,bigint,text,uuid)', 'execute');
