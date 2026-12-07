-- Rollback: 20270208001300_t2_shartnoma_tolov_param_v1. Mavjud funksiya O'ZGARTIRILMAGAN edi (faqat yangi funksiya qo'shilgan) — oldingi tana yo'q, DROP yetarli.
-- Yozilgan parametr qiymatlari (t2_shartnoma ustunlari #897 ga tegishli) QOLADI; command_log yozuvlari tarix sifatida qoladi.
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_shartnoma_tolov_param_v1(bigint, bigint, bigint, integer, jsonb, text, boolean, uuid);
commit;
