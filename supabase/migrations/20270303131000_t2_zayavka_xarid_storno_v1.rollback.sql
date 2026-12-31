-- Rollback 20270303131000: qo'shilgan funksiya, trigger va ustunlar olinadi, t2_korzinka avvalgi ta'rifiga qaytadi. storno paytida tushirilgan xarid miqdori qaytmaydi.
-- DIQQAT: storno_tarix (qaytarilgan kirimlar ro'yxati), tolov_tarix (qaytarilgan to'lov belgilari) va smeta_qator_id (qo'lda bog'lar) yo'qoladi. Qaytarilgan kirimlarning o'zi
-- (t2_sklad_harakat, holat 'bekor'), qoldiq, so'rov holati, audit va buyruq jurnali QOLADI. Kerak bo'lsa oldin eksport qiling.
begin;
drop trigger if exists t2_zayavka_kirim_qoriq_upd on public.t2_sklad_harakat;
drop trigger if exists t2_zayavka_kirim_qoriq_del on public.t2_sklad_harakat;
drop function if exists public._t2_zayavka_kirim_qoriq_trg();
drop index if exists public.t2_zayavka_xarid_harakat_ix;
-- Ko'rinishning avvalgi ta'rifi (20270212003800). DIQQAT: qaytarilgan kirimlar yana korzinkada ko'rinadi, ularni tiklash qoldiqni ikki marta qo'shadi.
create or replace view public.t2_korzinka as
 select t2_obyekt.id, t2_obyekt.nom as nomi, 't2_obyekt'::text as jadval, t2_obyekt.kompaniya_id, t2_obyekt.yangilandi as ochirilgan_vaqt,
        null::bigint as ochirgan_id
   from t2_obyekt where t2_obyekt.holat = 'bekor'
 union all
 select t2_shaxsiy_smeta.id, t2_shaxsiy_smeta.nom, 't2_shaxsiy_smeta'::text, t2_shaxsiy_smeta.kompaniya_id, t2_shaxsiy_smeta.yangilandi,
        null::bigint
   from t2_shaxsiy_smeta where t2_shaxsiy_smeta.holat = 'bekor'
 union all
 select t2_sklad_harakat.id, t2_sklad_harakat.nomi, 't2_sklad_harakat'::text, t2_sklad_harakat.kompaniya_id, t2_sklad_harakat.yaratildi,
        null::bigint
   from t2_sklad_harakat where t2_sklad_harakat.holat = 'bekor'
 union all
 select l.id, l.nom, 't2_loyiha'::text, l.kompaniya_id, a.vaqt, a.kim_id
   from t2_loyiha l join t2_arxiv_yozuv a on a.tur = 'loyiha' and a.rid = l.id where l.holat = 'bekor'
 union all
 select s.id, btrim(coalesce(s.raqam, '') || ' ' || coalesce(s.nom, '')), 't2_shartnoma'::text, s.kompaniya_id, a.vaqt, a.kim_id
   from t2_shartnoma s join t2_arxiv_yozuv a on a.tur = 'shartnoma' and a.rid = s.id where s.holat = 'bekor'
 union all
 select k.id, k.nom, 't2_kontragent'::text, k.kompaniya_id, a.vaqt, a.kim_id
   from t2_kontragent k join t2_arxiv_yozuv a on a.tur = 'kontragent' and a.rid = k.id where k.holat = 'bekor'
 union all
 select r.id, 'AOSR ' || coalesce(r.raqam, ''), 't2_aosr'::text, r.kompaniya_id, a.vaqt, a.kim_id
   from t2_aosr r join t2_arxiv_yozuv a on a.tur = 'aosr' and a.rid = r.id where r.holat = 'bekor'
 union all
 select f.id, 'F2 ' || coalesce(f.raqam, ''), 't2_akt'::text, f.kompaniya_id, a.vaqt, a.kim_id
   from t2_akt f join t2_arxiv_yozuv a on a.tur = 'akt' and a.rid = f.id where f.holat = 'bekor';
drop function if exists public.t2_zayavka_tolangan_v1(bigint, bigint, text);
drop function if exists public.t2_zayavka_xarid_tolov_bekor_v1(bigint, bigint, bigint, text, uuid);
drop function if exists public._t2_zayavka_oy_yopiq_v1(bigint, timestamptz);
drop function if exists public.t2_zayavka_kirimlar_v1(bigint, bigint, bigint, text);
drop function if exists public.t2_zayavka_zanjir_v1(bigint, bigint, bigint, bigint);
drop function if exists public._t2_zayavka_buyurtma_qatorlari_v1(bigint, bigint[], boolean);
drop function if exists public._t2_zayavka_smeta_qator_v1(bigint, bigint);
drop function if exists public.t2_zayavka_qator_bogla_v1(bigint, bigint, bigint, bigint, uuid);
drop function if exists public.t2_zayavka_xarid_storno_v1(bigint, bigint, bigint, text, uuid);
drop function if exists public._t2_zayavka_takror_iz_v1(uuid, bigint, text, text);
drop index if exists public.t2_erp_taminot_smeta_qator_ix;
alter table public.t2_erp_taminot drop column if exists smeta_qator_id;
alter table public.t2_zayavka_xarid drop column if exists storno_tarix;
alter table public.t2_zayavka_xarid drop column if exists tolov_tarix;
alter table public.t2_zayavka_xarid drop column if exists qaytarilgan;
notify pgrst, 'reload schema';
commit;
