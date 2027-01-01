-- Rollback 20270302220000: ikkita yangi o'qish funksiyasi va uchta yordamchi. Ma'lumot o'zgarmaydi; ekran «server yangilanishini kutyapti» holatiga qaytadi.
drop function if exists public.t2_chizma_tasir_belgi_v1(bigint,bigint,bigint);
drop function if exists public.t2_chizma_kutilmoqda_v1(bigint,bigint,bigint);
drop function if exists public._t2_chizma_nomda_belgi_v1(text,text);
drop function if exists public._t2_chizma_varaq_belgi_v1(text,text);
drop function if exists public._t2_chizma_belgi_norm_v1(text);
