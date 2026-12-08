-- 20270212000900_t2_aosr_imzo_pdf_v1 qabul tekshiruvi (faqat o'qish; bo'sh natija = yaxshi).
select 'FUNKSIYA_YOQ: ' || f as muammo
  from unnest(array['t2_aosr_sana_muammo_v1', 't2_aosr_komissiya_toldir_v1', 't2_aosr_fayl_biriktir_v1', 't2_aosr_fayllar_v1', '_t2_aosr_sana_qorovul']) f
 where not exists (select 1 from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = f)
union all
select 'TRIGGER_YOQ' where not exists (select 1 from pg_trigger where tgname = 't2_aosr_sana_qorovul' and not tgisinternal)
union all
select 'JADVAL_YOQ' where to_regclass('public.t2_aosr_fayl') is null
union all
select 'RLS_YOQ' where exists (select 1 from pg_class where oid = 'public.t2_aosr_fayl'::regclass and not relrowsecurity);
