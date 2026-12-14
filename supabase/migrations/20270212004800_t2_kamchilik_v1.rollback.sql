-- Qaytarish: t2_kamchilik_v1. Mukofot sifatida berilgan tokenlar BU yerda qaytarilmaydi (t2_token_harakat daftari o'zgarmaydi).
drop function if exists public.t2_kamchilik_xabar_belgila_v1(bigint, boolean);
drop function if exists public.t2_kamchilik_xabar_ol_v1(integer);
drop function if exists public.t2_kamchilik_holat_v1(bigint, bigint, text, text, numeric, bigint, uuid);
drop function if exists public.t2_kamchilik_sozlama_saqla_v1(bigint, text, numeric, uuid);
drop function if exists public.t2_kamchilik_sozlama_ol_v1(bigint);
drop function if exists public.t2_kamchilik_paket_v1(bigint, bigint);
drop function if exists public.t2_kamchilik_royxat_v1(bigint, text, text, text, text, bigint, integer);
drop function if exists public.t2_kamchilik_triage_yoz_v1(bigint, boolean, text, text, text, text, text, bigint, text);
drop function if exists public.t2_kamchilik_nomzod_v1(bigint, text);
drop function if exists public.t2_kamchilik_triage_ol_v1(integer);
drop function if exists public.t2_kamchilik_mening_v1(bigint);
drop function if exists public.t2_kamchilik_yubor_v1(bigint, bigint, text, text, bigint, text, jsonb, jsonb, jsonb, jsonb, bigint, boolean, uuid);
drop function if exists public._t2_kamchilik_yigim_tozala_v1(jsonb, text);
drop function if exists public._t2_kamchilik_sir_tozala_v1(text);
drop table if exists public.t2_kamchilik;
drop table if exists public.t2_kamchilik_mukofot_sozlama;
