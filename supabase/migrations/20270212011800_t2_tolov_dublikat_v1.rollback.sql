-- ROLLBACK 20270212011800_t2_tolov_dublikat_v1: yangi RPC lar, yordamchi va «dublikat emas» jurnali olib tashlanadi.
-- DIQQAT: jurnal o'chadi (belgilangan juftlar qayta «ehtimoliy dublikat» bo'lib chiqadi). Mavjud to'lov funksiyalari va t2_tolov qatorlariga TEGILMAYDI.
begin;
drop function if exists public.t2_tolov_dublikat_inkor_v1(bigint, bigint, bigint, bigint, text, uuid);
drop function if exists public.t2_tolov_dublikat_tekshir_v1(bigint, bigint, bigint, numeric, date, text, text);
drop function if exists public.t2_tolov_dublikat_royxat_v1(bigint, bigint, integer);
drop function if exists public._t2_tolov_dublikat_juft_v1(bigint, bigint);
drop table if exists public.t2_tolov_dublikat_inkor;
commit;
