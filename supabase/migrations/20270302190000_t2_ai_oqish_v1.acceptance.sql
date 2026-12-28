-- ACCEPTANCE 20270302190000: hamma qator ok=true va tekshirilgan > 0 bo'lishi shart (faqat katalog o'qiladi).
with fn(nom) as (values ('public.t2_prorab_bugun_v1(bigint,bigint)'), ('public.t2_aosr_yetishmaydi_v1(bigint,bigint)'),
  ('public.t2_bux_yozilmagan_v1(bigint,bigint)'), ('public.t2_yb_bosh_v1(bigint,jsonb)')),
p as (select fn.nom, pr.oid, pr.prosecdef, pr.provolatile, pg_get_functiondef(pr.oid) as def from fn join pg_proc pr on pr.oid = to_regprocedure(fn.nom))
select 'funksiyalar bor' as nom, count(*)::int as tekshirilgan, count(*) = 4 as ok from p
union all select 'anon yopiq', count(*)::int, count(*) = 4 from p where not has_function_privilege('anon', p.oid, 'execute')
union all select 'authenticated yopiq', count(*)::int, count(*) = 4 from p where not has_function_privilege('authenticated', p.oid, 'execute')
union all select 'service_role ochiq', count(*)::int, count(*) = 4 from p where has_function_privilege('service_role', p.oid, 'execute')
union all select 'security definer + stable', count(*)::int, count(*) = 4 from p where p.prosecdef and p.provolatile = 's'
union all select 'ruxsat tekshiruvi', count(*)::int, count(*) = 4 from p where p.def ~ 't2_require_permission_v2|_t2_bux_ruxsat|_t2_yb_tashuvchi_tanla'
union all select 'pul maydoni javobda yo''q', count(*)::int, count(*) = 4 from p where p.def !~* '''(narx|tannarx|marja|ustama|summa|usd)[a-z_]*'',';
