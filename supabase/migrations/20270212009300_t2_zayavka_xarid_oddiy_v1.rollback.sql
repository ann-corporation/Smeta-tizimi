-- Rollback: xarid oddiy yo'li (20270212009300). Mavjud zayavka/sklad funksiyalari bu migratsiyada o'zgarmagan — faqat qo'shilganlar olinadi.
-- DIQQAT: t2_zayavka_xarid dagi yozuvlar yo'qoladi; ular yaratgan obyekt kirimlari (t2_sklad_harakat, manba 'zayavka_xarid') va
-- zayavka holatlari QOLADI (ombor qoldig'i to'g'ri bo'lib qolishi uchun). Rollbackdan oldin kerak bo'lsa jadvalni eksport qiling.
begin;
drop function if exists public.t2_zayavka_navbatim_v1(bigint, bigint);
drop function if exists public.t2_zayavka_xarid_bekor_v1(bigint, bigint, bigint, text, uuid);
drop function if exists public.t2_zayavka_xarid_tolandi_v1(bigint, bigint, bigint, text, uuid);
drop function if exists public.t2_zayavka_xarid_keldi_v1(bigint, bigint, bigint, numeric, text, uuid);
drop function if exists public.t2_zayavka_xarid_oldim_v1(bigint, bigint, bigint, numeric, numeric, numeric, text, bigint, text, text, uuid);
drop function if exists public.t2_zayavka_tasdiq_v1(bigint, bigint, bigint, text, text, uuid);
drop function if exists public.t2_zayavka_sorov_v1(bigint, bigint, bigint, text, numeric, text, date, text, uuid);
drop function if exists public._t2_zayavka_jurnal(uuid, bigint, text, jsonb);
drop function if exists public._t2_zayavka_takror(uuid, bigint, text);
drop table if exists public.t2_zayavka_xarid;
commit;
