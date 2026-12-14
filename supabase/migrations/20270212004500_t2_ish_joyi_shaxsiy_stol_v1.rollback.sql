-- ROLLBACK: T2-ISH-JOYI-SHAXSIY-STOL-V1. Faqat 2 funksiya tushadi; yoqilgan/o'chirilgan modul tanlovlari (t2_capability_override) saqlanadi.
drop function if exists public.t2_ish_joyi_shaxsiy_modul_v1(bigint,text,text,uuid);
drop function if exists public.t2_ish_joyi_shaxsiy_stol_v1(bigint);
