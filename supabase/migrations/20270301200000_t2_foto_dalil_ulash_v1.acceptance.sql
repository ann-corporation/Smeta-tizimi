-- 20270301200000 tekshiruvi: faqat o'qiydi, har qator ok = true bo'lishi kerak.
with f as (
  select p.oid, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname in ('t2_foto_dalil_royxat_v1', 't2_foto_dalil_hujjat_ol_v1')
)
select 'ikkala funksiya bor' as tekshiruv, count(*) = 2 as ok from f
union all
select 'anon/authenticated chaqira olmaydi, service_role chaqiradi', count(*) = 2 and coalesce(bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute') and has_function_privilege('service_role', oid, 'execute')), false) from f
union all
select 'ikkalasi ham tomon ruxsatini tekshiradi', count(*) = 2 and coalesce(bool_and(position('t2_tomon_ruxsat_bor' in pg_get_functiondef(oid)) > 0), false) from f
union all
select 'foto resursi faol va faqat korish', count(*) = 1 from public.t2_tomon_resurs where kalit = 'foto' and faol and amallar = array['korish'];
