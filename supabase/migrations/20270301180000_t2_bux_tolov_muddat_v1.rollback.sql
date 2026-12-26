-- Orqaga qaytarish: 20270301180000. Kiritilgan muddatlar va yopish tarixi o'chadi.
drop function if exists public.t2_bux_tolov_muddat_yoz_v1(bigint, bigint, bigint, date, uuid);
drop function if exists public.t2_bux_tolov_muddat_v1(bigint, bigint, date);
drop function if exists public.t2_bux_topilma_yopish_v1(bigint, bigint, text, text, text, uuid);
drop function if exists public.t2_bux_topilma_yopish_ol_v1(bigint, bigint);
drop table if exists public.t2_bux_tolov_muddat;
drop table if exists public.t2_bux_topilma_yopish;
