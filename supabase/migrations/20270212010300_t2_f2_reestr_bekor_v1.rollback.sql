-- Rollback 20270212010300_t2_f2_reestr_bekor_v1: yangi 3 funksiya olib tashlanadi. Jadval/ma'lumot o'zgarmaydi
-- (qo'lda yopilgan reestr qatorlari holat='bekor' bo'lib qoladi; kerak bo'lsa alohida, ongli ravishda qaytariladi).
begin;
drop function if exists public.t2_f2_reestr_bekor_korish_v1(bigint, bigint, bigint);
drop function if exists public.t2_f2_reestr_bekor_v1(bigint, bigint, bigint, integer, text, uuid);
drop function if exists public._t2_f2_reestr_yopish_qoida_v1(bigint);
commit;
