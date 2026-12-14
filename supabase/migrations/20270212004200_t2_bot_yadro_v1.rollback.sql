-- Rollback 20270212004200: avval 20270212004300 rollback qilinadi. Bot jadvallari va funksiyalari olib tashlanadi (bot natijalari yo'qoladi; suhbatdagi xabarlar Durable Object'da qoladi).
drop function if exists public.t2_bot_xabar_holat_v1(bigint, bigint, text, uuid);
drop function if exists public.t2_bot_sozlama_v1(bigint, text, boolean, integer, boolean, uuid);
drop function if exists public.t2_bot_ol_v1(bigint, text);
drop function if exists public._t2_bot_ruxsat_v1(bigint, text);
drop table if exists public.t2_bot_kesh;
drop table if exists public.t2_bot_xabar;
drop table if exists public.t2_bot_sozlama;
drop table if exists public.t2_bot;
