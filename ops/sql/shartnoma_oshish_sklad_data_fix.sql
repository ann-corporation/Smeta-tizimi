-- SHARTNOMA-OSHISH-SKLAD-20261208 — MA'LUMOT TUZATISHI. QO'LLANMAGAN (egasi tasdig'i kerak). Avval migratsiya 20270212000700 qo'llanadi.
-- Asl smeta qatorlari konstitutsiyaviy (o'zgarmaydi): bu yerda faqat KATEGORIYA belgisi (kat) tuzatiladi, summa/hajm/narx tegilmaydi.
-- Tasdiqlangan F-2 ga kirgan qatorlarga TEGILMAYDI (muzlagan). Standart: ROLLBACK.

-- ===== 1. DRY-RUN (faqat SELECT) =====
-- 1a. Uskuna (tur=ob) qatori material kategoriyasida, tasdiqlangan F-2 da yo'q - tuzatiladigan qatorlar (obyekt 151: 84 МАТ, 15 КАБ; kompaniya 123).
select q.obyekt_id, q.kat, count(*) soni, sum(q.summa) summa
  from public.t2_qator q join public.t2_obyekt o on o.id = q.obyekt_id and o.kompaniya_id = 123
 where q.versiya_holat = 'faol' and q.tur = 'ob' and q.kat = 'МАТ'
   and not exists (select 1 from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
                    where aq.qator_id = q.id and a.tur = 'f2' and a.holat = 'tasdiqlangan')
 group by 1, 2 order by 1;
-- 1b. Pul ta'siri (F-2 №40, akt 2130, obyekt 151) - YADRO kaskadi bilan oldin/keyin (ustamasiz o'zgarmaydi, kategoriya almashadi):
with nk as (select nk from public.t2_akt_podval where akt_id = 2130),
c as (
  select jsonb_build_object('chel',1511348071.33,'mash',194910644.32,'mat',4690020541.21,'ob',8277737797.36,'mk',13366067.87,'kab',151462319.91,'bez',146776015.86) a,
         jsonb_build_object('chel',1511348071.33,'mash',194910644.32,'mat',4690020541.21-78651656.64,'ob',8277737797.36+78651656.64,'mk',13366067.87,'kab',151462319.91,'bez',146776015.86) b)
select (public._t2_nakrutka_kaskad_v1(c.a, nk.nk, true))->>'itogo4' oldin_ustamali, (public._t2_nakrutka_kaskad_v1(c.b, nk.nk, true))->>'itogo4' keyin_ustamali,
       (public._t2_nakrutka_kaskad_v1(c.a, nk.nk, true))->>'vsego' oldin_qqs_bilan, (public._t2_nakrutka_kaskad_v1(c.b, nk.nk, true))->>'vsego' keyin_qqs_bilan
  from c, nk;
-- 1c. Sklad qatorlari bazasi kesishgan faol podvallar (foiz > 0 bo'lsa ikki marta sklad):
select p.obyekt_id, p.id podval_id
  from public.t2_nakrutka_podval p where p.faol and p.kompaniya_id = 123 and (public._t2_qator_transport_xato_v1(p.obyekt_id)->'xulosa'->>'sklad_xato_soni')::int > 0;

-- ===== 2. TUZATISH (ROLLBACK bilan; qo'llash uchun oxirgi qatorni COMMIT ga almashtiring) =====
begin;
update public.t2_qator q set kat = 'ОБ'
  from public.t2_obyekt o
 where o.id = q.obyekt_id and o.kompaniya_id = 123
   and q.versiya_holat = 'faol' and q.tur = 'ob' and q.kat = 'МАТ'
   and not exists (select 1 from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
                    where aq.qator_id = q.id and a.tur = 'f2' and a.holat = 'tasdiqlangan');
-- natija tekshiruvi: obyekt 151 transport/sklad auditi toza bo'lishi kerak
select public._t2_qator_transport_xato_v1(151)->'xulosa' xulosa;
rollback;  -- COMMIT faqat egasi tasdig'idan keyin (va oldin t2_snapshot olinadi)
