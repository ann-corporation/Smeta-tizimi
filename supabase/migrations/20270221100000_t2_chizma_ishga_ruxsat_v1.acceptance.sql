-- Acceptance: 20270221100000_t2_chizma_ishga_ruxsat_v1 (faqat o'qiydi; har qator ok = true).
select 'ustunlar' as tekshiruv, (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 't2_chizma_revizya'
         and column_name in ('buyurtmachi_aloqa_id', 'kutilgan_aloqalar')) = 2 as ok
union all select 'funksiyalar', (select count(distinct proname) from pg_proc where pronamespace = 'public'::regnamespace and proname in
         ('t2_chizma_buyurtmachi_v1', 't2_chizma_buyurtmachiga_chiqar_v1', '_t2_tomon_chizma_ruxsat_sorov_v1', '_t2_tomon_chizma_ruxsat_yetkaz', '_t2_chizma_revizya_kor',
         't2_chizma_togridan_chiqar_v1', '_t2_tomon_chizma_chiqar_v1')) = 7
union all select 'faqat service_role', not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace
         and p.proname in ('t2_chizma_buyurtmachi_v1', 't2_chizma_buyurtmachiga_chiqar_v1', '_t2_tomon_chizma_ruxsat_sorov_v1', '_t2_chizma_revizya_kor',
                           't2_chizma_chiqar_v1', 't2_chizma_togridan_chiqar_v1', '_t2_tomon_chizma_chiqar_v1')
         and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute')))
union all select 'trigger', exists (select 1 from pg_trigger where tgname = 't2_chizma_ruxsat_yetkaz_trg' and tgrelid = 'public.t2_tomon_taqdim'::regclass and tgenabled <> 'D')
union all select 'tasdiqsiz yetkazilgan taqdim yoq', not exists (
  select 1 from public.t2_chizma_revizya r join public.t2_tomon_taqdim q on q.manba_jadval = 't2_chizma_revizya' and q.manba_id = r.id and q.aloqa_id = any (r.kutilgan_aloqalar)
   where r.buyurtmachi_aloqa_id is not null and not exists (select 1 from public.t2_tomon_taqdim b where b.manba_jadval = 't2_chizma_revizya' and b.manba_id = r.id
          and b.aloqa_id = r.buyurtmachi_aloqa_id and b.holat = 'qabul'));
