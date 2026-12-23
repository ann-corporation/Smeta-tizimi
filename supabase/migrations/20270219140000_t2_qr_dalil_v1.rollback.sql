-- Rollback: 20270219140000_t2_qr_dalil_v1. Faqat o'qiydigan funksiya o'chadi; jadval va ma'lumotga tegilmaydi. Shlyuz funksiya yo'qligini biladi va avvalgidek ishlaydi.
begin;
drop function if exists public.t2_nashr_dalil_v1(text, bigint);
commit;
