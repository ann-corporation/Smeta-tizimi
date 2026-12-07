-- Avval ishlovchining bu RPC larni chaqiradigan relizini qaytaring.
drop function if exists public.t2_hujjat_tayyor_ol_v2(bigint, bigint, bigint, bigint);
drop function if exists public.t2_hujjat_yangila_backfill_v2(integer, integer);
drop function if exists public.t2_hujjat_yangila_tugat_v2(bigint, timestamptz, text, text, integer);
drop function if exists public.t2_hujjat_yangila_ol_v3(bigint, text[], jsonb);
drop index if exists public.t2_hujjat_yangila_navbat_band_idx;
drop index if exists public.t2_hujjat_yangila_navbat_muddati_idx;
