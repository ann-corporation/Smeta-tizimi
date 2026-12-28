-- ROLLBACK 20270302190000: faqat o'qish funksiyalari o'chiriladi, ma'lumot o'zgarmaydi.
begin;
drop function if exists public.t2_prorab_bugun_v1(bigint, bigint);
drop function if exists public.t2_aosr_yetishmaydi_v1(bigint, bigint);
drop function if exists public.t2_bux_yozilmagan_v1(bigint, bigint);
drop function if exists public.t2_yb_bosh_v1(bigint, jsonb);
commit;
