-- TEKSHIRUV: hamma qatorda ok = true bo'lishi kerak.
select 'holat qoralama ruxsat etilgan' as tekshiruv,
       exists (select 1 from pg_constraint where conrelid = 'public.t2_tomon_murojaat'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%qoralama%') as ok
union all
select 'lab predpisaniya qoralama bo''lib yaratiladi', position('qoralama' in (select prosrc from pg_proc where oid = 'public._t2_tomon_lab_nomos_v1(bigint)'::regprocedure)) > 0
union all
select 'lab predpisaniya hodisa yozmaydi', position('t2_tomon_hodisa' in (select prosrc from pg_proc where oid = 'public._t2_tomon_lab_nomos_v1(bigint)'::regprocedure)) = 0
union all
select 'tasdiqlash qarori bor', position('tasdiqlash' in (select prosrc from pg_proc where oid = 'public.t2_tomon_murojaat_qaror_v1(bigint,bigint,bigint,text,text)'::regprocedure)) > 0
union all
select 'AOSR qorovuli qoralamani ham sanaydi', position('qoralama' in (select prosrc from pg_proc where oid = 'public._t2_aosr_tasdiq_qorovul()'::regprocedure)) > 0
union all
select 'fayl biriktirish yopiq', not has_function_privilege('authenticated', 'public._t2_tomon_lab_fayl_biriktir_v1(bigint,bigint,bigint)', 'execute');
