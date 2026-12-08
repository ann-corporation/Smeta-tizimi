-- Rollback: 20270212001900_t2_bitim_reestr_v1. DIQQAT: bitim reestri, tomonlar va obyekt pasporti bosqichlari o'chadi.
-- Manba jadvallar (t2_shartnoma, t2_tomon_aloqa, t2_buyurtma, ...) o'zgarmagan — ular tegilmaydi.
drop function if exists public.t2_bitim_backfill_v1(bigint,bigint,boolean,uuid);
drop function if exists public._t2_bitim_nomzod_v1(bigint);
drop function if exists public.t2_obyekt_pasport_v1(bigint,bigint,bigint);
drop function if exists public.t2_bitim_ol_v1(bigint,bigint,bigint);
drop function if exists public.t2_bitim_royxat_v1(bigint,bigint,bigint);
drop function if exists public._t2_bitim_nomzod_idlar_v1(bigint);
drop function if exists public._t2_bitim_korish_v1(bigint,bigint,bigint,bigint);
drop function if exists public._t2_bitim_holat_v1(bigint);
drop function if exists public._t2_bitim_vakillar_v1(bigint);
drop function if exists public._t2_bitim_tomon_nom_v1(bigint);
drop function if exists public._t2_bitim_nom_v1(bigint);
drop function if exists public._t2_bitim_obyektlar_v1(bigint);
drop function if exists public._t2_bitim_sinovmi_v1(text);
drop table if exists public.t2_obyekt_pasport;
drop table if exists public.t2_bitim_tomon;
drop table if exists public.t2_bitim;
drop table if exists public.t2_bitim_kirish_usul;
drop table if exists public.t2_bitim_turi;
