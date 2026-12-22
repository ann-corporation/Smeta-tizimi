-- ROLLBACK 20270212011200_t2_kalendar_reja_v1: kalendar reja funksiyalari va jadvali olib tashlanadi.
-- DIQQAT: saqlangan bog'liqliklar, kalendar va baza (baseline) yo'qoladi. t2_grafik_sozlama (davomiylik/brigada/boshlanish) TEGILMAYDI.
-- Rollbackdan keyin UI avtomatik brauzer qoralamasiga qaytadi (shlyuz FUNKSIYA_YOQ). Eslatma: jadvalda qator bo'lsa, avval eksport qiling:
--   select obyekt_id, reja from public.t2_grafik_kalendar;
begin;
drop function if exists public.t2_grafik_kalendar_saqla_v1(bigint, bigint, bigint, jsonb, integer, uuid);
drop function if exists public.t2_grafik_kalendar_ol_v1(bigint, bigint, bigint);
drop function if exists public._t2_grafik_kalendar_ulush_v1(bigint);
drop function if exists public._t2_grafik_kalendar_tekshir_v1(jsonb);
drop table if exists public.t2_grafik_kalendar;
commit;
