-- ROLLBACK: 20270203000500 (outbox yetkazish v1). Telegram navbat/natija funksiyalari 20261203000500 dagi ASL holatiga qaytariladi
-- (o'sha migratsiyadagi funksiya matnini qayta qo'llang: faqat uning 2-3-bo'limlari). DIQQAT: push jadvallari (qurilma tokenlari, holat jurnali) o'chadi.
begin;
drop function if exists public.t2_bildirishnoma_yetkaz_tozala_v1(integer);
drop function if exists public.t2_bildirishnoma_push_natija_v1(jsonb, integer);
drop function if exists public.t2_bildirishnoma_push_navbat_v1(integer, integer);
drop function if exists public.t2_bildirishnoma_qurilma_ochir_v1(bigint, text);
drop function if exists public.t2_bildirishnoma_qurilma_yoz_v1(bigint, text, text, text);
drop table if exists public.t2_bildirishnoma_push;
drop table if exists public.t2_bildirishnoma_qurilma;
drop index if exists public.t2_bildirishnoma_yangi_idx;
-- Telegram: eski (faqat hujjat.%, backoffsiz) tana qaytarilmaguncha yangi funksiyalar ishlayveradi; keyingi_urinish ustuni zararsiz.
-- To'liq qaytarish: 20261203000500_t2_hujjat_eslatma_cron_v1.sql ichidagi t2_bildirishnoma_tg_navbat_v1 / _natija_v1 ni qayta ishga tushiring,
-- so'ng: alter table public.t2_bildirishnoma_tg drop column if exists keyingi_urinish; drop function if exists public.t2_bildirishnoma_yetkaz_mavzu_v1(text);
commit;
