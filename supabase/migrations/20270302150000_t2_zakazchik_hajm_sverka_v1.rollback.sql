-- Rollback 20270302150000: faqat yangi o'qish funksiyalari o'chadi; ma'lumot o'zgarmaydi.
drop function if exists public.t2_zakazchik_sverka_v1(bigint,bigint,bigint,bigint);
drop function if exists public.t2_zakazchik_hajm_v1(bigint,bigint,bigint,bigint,integer,integer);
drop function if exists public._t2_zakazchik_egasi_v1(bigint,bigint,bigint);
