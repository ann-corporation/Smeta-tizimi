-- Avval yangi RPC larni chaqiradigan veb va MCP relizlarini qaytaring.
drop trigger if exists t2_forma3_f2_eskirgan_trg on public.t2_akt;
drop function if exists public.t2_forma3_f2_eskirgan_trg();
drop function if exists public.t2_forma3_shartnoma_smeta_ol_v1(bigint,bigint);
drop function if exists public.t2_forma3_shartnoma_royxat_v2(bigint,bigint);
drop function if exists public.t2_forma3_qayta_hisobla_v1(bigint,bigint,bigint,integer,text,boolean);
drop function if exists public._t2_forma3_f2_versiya_v1(bigint,bigint);
drop index if exists public.t2_forma3_akt_akt_izlash_idx;
-- Oldin tasdiqlangan qoralama qayta hisobining raqami va manba tarixi saqlanadi.
