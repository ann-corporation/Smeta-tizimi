-- Rollback 20270302210000: faqat yangi o'qish funksiyasi o'chadi; ma'lumot o'zgarmaydi.
drop function if exists public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer);
