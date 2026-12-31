-- Rollback 20270304150000_t2_kirish_taklif_korish_v1: funksiya olib tashlanadi; sahifa umumiy matnga qaytadi (server FUNKSIYA_YOQ deydi). Ma'lumot o'zgarmaydi.
begin;
drop function if exists public.t2_kirish_taklif_korish_v1(text, text, text);
notify pgrst, 'reload schema';
commit;
