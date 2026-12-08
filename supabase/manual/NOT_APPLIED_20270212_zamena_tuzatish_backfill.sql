-- NOT APPLIED. ZAMENA-TUZATISH-20261208 backfill (migratsiya 20270212000400_t2_zamena_tuzatish_v1 dan KEYIN, qo'lda, egasi tasdig'i bilan).
-- Parametr: obyekt (standart 151 «№40», kompaniya 123). Kompaniya 17 ga TEGILMAYDI.
--
-- Nima tuzatiladi:
--  A) bandlar 7, 9, 10: ALOHIDA yozuv KERAK EMAS - almashtirilgan_hajm / bolalar holati / narx himoyasi HISOBLANGAN (migratsiya
--     funksiyalari), shuning uchun migratsiya o'zi mavjud 159 zamenani (obyekt 151) ham tuzatadi. 1-so'rov farqni ko'rsatadi.
--  B) band 11: ochiq F-2 qoralamada asl (to'liq almashtirilgan) qatorning MUSBAT hajmi zamena bilan birga turibdi (ikki hisob).
--     2-so'rov qatorlarni va summa farqini ko'rsatadi. 3-blok (ROLLBACK bilan) o'sha qatorlarni qoralamadan olib tashlaydi.
--  DIQQAT (qabul sharti): B qo'llansa F-2 qoralama jami KAMAYADI - bu band 11 ning o'zi (ikki marta hisob olib tashlanadi).
--  Qabul raqamlari (14 674 017 054,22 / 16 520 410 854,74 / QQS bilan 18 502 860 157,31) = 'f2_qoralama' o'lchovi (akt 2130) —
--  ular FAQAT B qo'llangunga qadar saqlanadi. smeta/smeta_joriy/fakt/f2 (tasdiqlangan) o'lchovlari hech qachon o'zgarmaydi.
--  Xavfsizroq yo'l: 2-so'rovdagi qator idlarini MCP `f2_qoralama_tahrir {akt_id, olib_tashla:[...]}` bilan olib tashlang (versiya CAS, audit bor).

-- ============ 1) DRY-RUN (SELECT): aslning almashtirilgan hajmi: HOZIR -> migratsiyadan keyin (REJA qoplash bilan) ============
with par as (select 151::bigint as obyekt_id),
reja as (   -- t2_zamena_reja_qoplash_v1 ning aynan nusxasi (migratsiyagacha ham ishlaydi)
  select z.replaces_line_id as asl_id,
         sum(case when z.almashtirish_hajm is not null then z.almashtirish_hajm
                  when coalesce(z.birlik_key, lower(btrim(z.birlik))) is not distinct from coalesce(o.birlik_key, lower(btrim(o.birlik))) then coalesce(z.hajm, 0)
                  else coalesce(o.hajm, 0) end) as r
    from public.t2_qator z join public.t2_qator o on o.id = z.replaces_line_id and coalesce(o.versiya_holat, 'faol') = 'faol', par
   where z.obyekt_id = par.obyekt_id and z.change_type = 'REPLACEMENT' and coalesce(z.versiya_holat, 'faol') = 'faol'
     and case when exists (select 1 from public.t2_qator c where c.ota_id = z.id and coalesce(c.versiya_holat, 'faol') = 'faol')
              then exists (select 1 from public.t2_qator c where c.ota_id = z.id and coalesce(c.versiya_holat, 'faol') = 'faol' and c.summa is not null)
              else z.summa is not null end
   group by z.replaces_line_id)
select o.id as asl_qator_id, o.tur, o.hajm as asl_hajm, h.almashtirilgan_hajm as hozir,
       least(greatest(coalesce(h.almashtirilgan_hajm, 0), r.r),
             greatest(coalesce(o.hajm, 0) - coalesce((select sum(coalesce(aq.certified_quantity, aq.hajm)) from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
                                                       where aq.qator_id = o.id and a.tur = 'f2' and a.holat = 'tasdiqlangan'), 0), 0)) as keyin
  from reja r join public.t2_qator o on o.id = r.asl_id left join public.t2_qator_holat h on h.qator_id = o.id
 order by o.id;
-- Qisqacha: nechtasi o'zgaradi (asl qatorlar; bolalar ota orqali hisoblanadi).

-- ============ 2) DRY-RUN (SELECT): ochiq F-2 qoralamada ikki hisob (asl musbat hajm + zamena) ============
with par as (select 151::bigint as obyekt_id),
yopiq as (   -- hozirgi holat: t2_qator_holat.almashtirilgan_hajm + reja (1-so'rov bilan bir xil), qoldiq <= 0
  select q.id, q.tur, q.ota_id,
         least(greatest(coalesce(h.almashtirilgan_hajm, 0), coalesce(r.r, 0)),
               greatest(coalesce(q.hajm, 0) - coalesce((select sum(coalesce(aq.certified_quantity, aq.hajm)) from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
                                                         where aq.qator_id = q.id and a.tur = 'f2' and a.holat = 'tasdiqlangan'), 0), 0)) as alm,
         q.hajm,
         coalesce((select sum(coalesce(aq.certified_quantity, aq.hajm)) from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
                    where aq.qator_id = q.id and a.tur = 'f2' and a.holat = 'tasdiqlangan'), 0) as f2ok
    from par cross join public.t2_qator q
    left join public.t2_qator_holat h on h.qator_id = q.id
    left join lateral (select sum(case when z.almashtirish_hajm is not null then z.almashtirish_hajm
                                       when coalesce(z.birlik_key, lower(btrim(z.birlik))) is not distinct from coalesce(q.birlik_key, lower(btrim(q.birlik))) then coalesce(z.hajm, 0)
                                       else coalesce(q.hajm, 0) end) as r
                         from public.t2_qator z
                        where z.replaces_line_id = q.id and z.change_type = 'REPLACEMENT' and coalesce(z.versiya_holat, 'faol') = 'faol'
                          and case when exists (select 1 from public.t2_qator c where c.ota_id = z.id and coalesce(c.versiya_holat, 'faol') = 'faol')
                                   then exists (select 1 from public.t2_qator c where c.ota_id = z.id and coalesce(c.versiya_holat, 'faol') = 'faol' and c.summa is not null)
                                   else z.summa is not null end) r on true
   where q.obyekt_id = par.obyekt_id and coalesce(q.versiya_holat, 'faol') = 'faol' and q.tur in ('bl', 'rs', 'mat', 'ob')
     and (exists (select 1 from public.t2_qator zz where zz.replaces_line_id = q.id) or (q.tur <> 'bl' and exists (select 1 from public.t2_qator zz where zz.replaces_line_id = q.ota_id)))
)
select aq.akt_id, aq.id as akt_qator_id, aq.qator_id, y.tur, aq.certified_quantity, aq.certified_amount, y.hajm as asl_hajm, y.f2ok, y.alm
  from public.t2_akt a join public.t2_akt_qator aq on aq.akt_id = a.id join yopiq y on y.id = aq.qator_id, par
 where a.obyekt_id = par.obyekt_id and a.tur = 'f2' and a.holat = 'qoralama'
   and coalesce(aq.raw_snapshot->>'source', '') <> 'storno' and coalesce(aq.certified_quantity, 0) > 0
   and y.alm > 0 and greatest(coalesce(y.hajm, 0) - y.f2ok - y.alm, 0) <= 0.000001
 order by aq.qator_id;
-- Summa farqi uchun shu so'rovni sum(certified_amount) bilan o'rang (ustamasiz; ustamali/QQS yadro orqali: _t2_summa_paket_v1(..., 'f2_qoralama')).

-- ============ 3) QO'LLASH (faqat egasi tasdig'idan keyin; standart ROLLBACK) ============
-- begin;
--   create temp table _zam_dup on commit drop as <2-so'rov, akt_qator_id ustuni>;
--   -- ochiq qoralamada versiya CAS: t2_f2_qoralama_yangila_v1 yoki MCP f2_qoralama_tahrir ishlating; to'g'ridan DELETE faqat zaxira yo'l:
--   delete from public.t2_akt_qator where id in (select akt_qator_id from _zam_dup);
--   update public.t2_akt set versiya = versiya + 1, yangilandi = now() where id in (select distinct akt_id from _zam_dup);
--   select * from public._t2_summa_paket_v1(array[151::bigint], 'f2_qoralama');  -- farqni tekshiring
-- rollback;  -- tasdiqlangach commit
