-- ROLLBACK: T2-TOMON-QIDIR-HAMKOR-V1. Faqat 3 funksiya tushadi. Yuborilgan so'rovlar (t2_tomon_aloqa, turi='kontakt') o'chirilmaydi — oddiy aloqa qatorlari.
drop function if exists public.t2_tomon_hamkor_surash_v1(bigint,bigint,bigint,text,uuid,boolean);
drop function if exists public.t2_tomon_qidir_v1(bigint,bigint,text,integer,bigint[]);
drop function if exists public._t2_tomon_hamkor_holat_v1(bigint,bigint);
