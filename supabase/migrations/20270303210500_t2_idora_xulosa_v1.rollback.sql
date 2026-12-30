-- Rollback 20270303210500: faqat yangi o'qish funksiyasi o'chadi; ma'lumot o'zgarmaydi.
drop function if exists public.t2_akt_imzosiz_v1(bigint, bigint);
