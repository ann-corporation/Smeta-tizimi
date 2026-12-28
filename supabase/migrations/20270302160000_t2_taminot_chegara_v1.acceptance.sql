-- Acceptance (FAQAT O'QISH): migratsiya qo'llangach bitta qator qaytishi va ikkala ustun true bo'lishi shart.
select
  position('taminot.narx_chegara' in pg_get_functiondef('public.t2_kompaniya_sozlama_saqla_v1(bigint,bigint,text,jsonb,uuid)'::regprocedure)) > 0 as funksiya_kalitni_qabul_qiladi,
  exists (select 1 from pg_constraint where conrelid = 'public.t2_kompaniya_sozlama'::regclass and contype = 'c'
            and pg_get_constraintdef(oid) like '%taminot.narx_chegara%') as check_kalitni_qabul_qiladi;
