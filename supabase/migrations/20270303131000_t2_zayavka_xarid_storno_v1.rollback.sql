-- Rollback 20270303131000: faqat qo'shilgan funksiya va ustunlar olinadi.
-- DIQQAT: storno_tarix (qaytarilgan kirimlar ro'yxati) va smeta_qator_id (qo'lda bog'lar) yo'qoladi. Qaytarilgan kirimlarning o'zi
-- (t2_sklad_harakat, holat 'bekor'), qoldiq, so'rov holati, audit va buyruq jurnali QOLADI. Kerak bo'lsa oldin eksport qiling.
begin;
drop function if exists public.t2_zayavka_kirimlar_v1(bigint, bigint, bigint);
drop function if exists public.t2_zayavka_zanjir_v1(bigint, bigint, bigint, bigint);
drop function if exists public._t2_zayavka_buyurtma_qatorlari_v1(bigint, bigint[], boolean);
drop function if exists public._t2_zayavka_smeta_qator_v1(bigint, bigint);
drop function if exists public.t2_zayavka_qator_bogla_v1(bigint, bigint, bigint, bigint, uuid);
drop function if exists public.t2_zayavka_xarid_storno_v1(bigint, bigint, bigint, text, uuid);
drop function if exists public._t2_zayavka_takror_iz_v1(uuid, bigint, text, text);
drop index if exists public.t2_erp_taminot_smeta_qator_ix;
alter table public.t2_erp_taminot drop column if exists smeta_qator_id;
alter table public.t2_zayavka_xarid drop column if exists storno_tarix;
notify pgrst, 'reload schema';
commit;
