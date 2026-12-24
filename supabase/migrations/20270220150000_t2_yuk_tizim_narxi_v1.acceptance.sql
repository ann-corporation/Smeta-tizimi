-- Acceptance: 20270220150000_t2_yuk_tizim_narxi_v1 (faqat SELECT; hamma qator true bo'lishi kerak)
with f(imzo) as (values ('public.t2_yb_narx_hisobla_v1(bigint,bigint,jsonb)'), ('public.t2_yb_narx_yoz_v1(bigint,bigint,uuid,jsonb)'), ('public.t2_yb_narx_belgi_v1(bigint,jsonb)'),
  ('public.t2_yb_tarif_ol_v1(bigint,bigint,jsonb)'), ('public.t2_yb_tarif_saqla_v1(bigint,bigint,uuid,jsonb)'), ('public.t2_yb_platforma_tarif_ol_v1(bigint)'), ('public.t2_yb_platforma_tarif_saqla_v1(bigint,uuid,jsonb)'))
select 'RPC lar bor' as tekshiruv, (select bool_and(to_regprocedure(imzo) is not null) from f) as ok
union all select 'faqat service_role', (select bool_and(has_function_privilege('service_role', imzo, 'execute') and not has_function_privilege('anon', imzo, 'execute')
  and not has_function_privilege('authenticated', imzo, 'execute')) from f)
union all select 'security definer, search_path qotgan', (select bool_and(p.prosecdef and p.proconfig::text like '%search_path=public, pg_temp%') from f join pg_proc p on p.oid = to_regprocedure(f.imzo))
union all select 'ichki hisob tashqaridan yopiq', not has_function_privilege('anon', 'public._t2_yb_narx_hisob(bigint,jsonb)', 'execute') and not has_function_privilege('authenticated', 'public._t2_yb_narx_hisob(bigint,jsonb)', 'execute')
  and not has_function_privilege('anon', 'public._t2_yb_tarif_yoz(bigint,bigint,jsonb)', 'execute') and not has_function_privilege('authenticated', 'public._t2_yb_tarif_yoz(bigint,bigint,jsonb)', 'execute')
union all select 'tarif jadvali RLS bilan yopiq', (select relrowsecurity from pg_class where oid = 'public.t2_yb_tarif'::regclass)
  and not has_table_privilege('anon', 'public.t2_yb_tarif', 'select') and not has_table_privilege('authenticated', 'public.t2_yb_tarif', 'select')
union all select 'yuk ustunlari bor', (select count(*) = 3 from information_schema.columns where table_schema = 'public' and table_name = 't2_yb_yuk'
  and column_name in ('tizim_narx_qqs_siz', 'tizim_narx_hisob', 'platforma_narx_qqs_siz'))
union all select 'sinf nomdan topiladi (kirill va lotin)', public._t2_yb_yuk_sinfi('Песок речной') = 'sochma' and public._t2_yb_yuk_sinfi('Shag‘al 5-20') = 'sochma' and public._t2_yb_yuk_sinfi('АРМАТУРА А500') = 'metall'
  and public._t2_yb_yuk_sinfi('Noma’lum narsa') is null
union all select 'tarifsiz narx yo''q (null)', (select h -> 'narx' = 'null'::jsonb and h ->> 'sabab' in ('TARIF_YOQ', 'MASOFA_YOQ') from (select public._t2_yb_narx_hisob(null, '{"nom":"Qum","tonna":1}'::jsonb) h) z);
