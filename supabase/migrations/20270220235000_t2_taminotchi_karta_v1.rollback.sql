-- Qo'shilgan ta'minotchi qatorlari ma'lumot — o'chirilmaydi, faqat funksiyalar olinadi.
drop function if exists public.t2_taminotchi_qosh_v1(bigint, bigint, text, text, uuid);
drop function if exists public.t2_taminotchilar_v1(bigint, bigint);
drop function if exists public._t2_taminotchi_huquq_v1(bigint, bigint);
notify pgrst, 'reload schema';
