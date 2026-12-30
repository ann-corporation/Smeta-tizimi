-- Rollback 20270302220000: ikkita yangi o'qish funksiyasi. Ma'lumot o'zgarmaydi; ekran «server yangilanishini kutyapti» holatiga qaytadi.
drop function if exists public.t2_chizma_tasir_belgi_v1(bigint,bigint,bigint,text,bigint[]);
drop function if exists public.t2_chizma_kutilmoqda_v1(bigint,bigint,bigint);
