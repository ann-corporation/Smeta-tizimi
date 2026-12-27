-- Rollback 20270302120000: uchta yangi funksiya va bitta yangi ustun. Belgilangan bo'limlar yo'qoladi (boshqa ma'lumot o'zgarmaydi).
drop function if exists public.t2_chizma_tasir_karta_v1(bigint,bigint,bigint);
drop function if exists public.t2_chizma_bolim_belgila_v1(bigint,bigint,bigint,text[]);
drop function if exists public.t2_chizma_bolimlar_v1(bigint,bigint,bigint);
alter table public.t2_chizma_revizya drop column if exists tasir_bolimlar;
