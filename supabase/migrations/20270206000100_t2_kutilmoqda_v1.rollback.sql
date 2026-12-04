-- Orqaga: S1 «Sizdan kutilmoqda» o'qish RPC'i va qisman indeks olib tashlanadi (boshqa jadval/funksiyaga tegilmaydi).
drop function if exists public.t2_kutilmoqda_v1(bigint, bigint, integer, integer, bigint);
drop index if exists public.t2_izoh_egasi_faol_idx;
