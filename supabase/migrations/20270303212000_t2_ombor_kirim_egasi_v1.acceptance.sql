-- Acceptance 20270303212000 (faqat o'qiydi). Aniq 5 qator qaytadi, har birida ok = true bo'lishi shart.
with f as (select p.* from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
  and p.proname in ('t2_ombor_kirim_egasi_yoz_v1', 't2_ombor_prixod_buyurtmachi_v1', 't2_ombor_kirim_egasi_royxat_v1', '_t2_ombor_kirim_egasi_faol_v1', '_t2_ombor_kirim_tirik_v1', '_t2_ombor_kirim_bekor_v1'))
select 'funksiyalar: 6 ta, definer' as tekshiruv, count(*) = 6 and bool_and(prosecdef) as ok from f
union all
select 'ochiq funksiyalar faqat service_role', count(*) = 3 and bool_and(has_function_privilege('service_role', oid, 'execute') and not has_function_privilege('anon', oid, 'execute')
  and not has_function_privilege('authenticated', oid, 'execute')) from f where proname not like '\_%'
union all
select 'ichki funksiyalar hech kimga', count(*) = 3 and not bool_or(has_function_privilege('service_role', oid, 'execute') or has_function_privilege('anon', oid, 'execute')) from f where proname like '\_%'
union all
select 'belgi daftari: RLS yoqilgan, to''g''ridan yozib bo''lmaydi', c.relrowsecurity and not has_table_privilege('service_role', c.oid, 'insert, update, delete') and not has_table_privilege('anon', c.oid, 'select')
  from pg_class c where c.oid = 'public.t2_ombor_kirim_egasi'::regclass
union all
select 'kirim yozadigan funksiya o''zgarmagan', position('t2_ombor_kirim_egasi' in pg_get_functiondef('public.t2_ombor_prixod_v1(bigint,bigint,bigint,text,text,numeric,date,text,text,text,text,uuid)'::regprocedure)) = 0;
