-- Rollback: WP-17 shartnoma kartasi. Diqqat: kiritilgan to'liq qiymat / limit / ekspertiza / sana manbasi / tender koeffitsienti yo'qoladi - avval eksport qiling.
begin;
drop function if exists public.t2_shartnoma_karta_royxat_v1(bigint, bigint, bigint);
drop function if exists public.t2_shartnoma_karta_saqla_v1(bigint, bigint, bigint, jsonb, integer, uuid);
drop table if exists public.t2_shartnoma_karta;
commit;
