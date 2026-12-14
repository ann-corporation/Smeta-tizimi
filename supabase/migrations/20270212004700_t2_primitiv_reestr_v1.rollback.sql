-- ROLLBACK: T2-PRIMITIV-REESTR-V1. View va 2 funksiya tushadi. Backfill ochgan shaxsiy ish joylari oddiy t2_kompaniya qatorlari — o'chirilmaydi.
drop function if exists public.t2_primitiv_backfill_v1(bigint,boolean,uuid);
drop function if exists public.t2_primitiv_hisob_v1(bigint);
drop view if exists public.t2_primitiv_v;
