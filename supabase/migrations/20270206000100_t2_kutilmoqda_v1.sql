-- S1 «Sizdan kutilmoqda» (EKOTIZIM_ARXITEKTURA_V3 §6.2 poydevor (a)): foydalanuvchidan kutilayotgan imzo / tasdiq / javob / yuklash
-- bitta ro'yxatda. FAQAT O'QISH: mavjud jadvallar o'zgarmaydi, backfill yo'q, issiq jadvalga trigger yo'q.
--
-- Manbalar (UNION): t2_tomon_taqdim (imzo), t2_hujjat_zanjir+qadam (tasdiq), t2_tomon_murojaat + t2_xat + t2_izoh (javob),
-- t2_topshiriq (yuklash / bajarilganini tasdiqlash). t2_outbox + t2_bildirishnoma: kartaning «o'qilmagan» belgisi manbai
-- (foydalanuvchining o'qilmagan bildirishnomasi -> outbox.entity_jadval/entity_id). «O'qildi» belgisi MAVJUD
-- t2_bildirishnoma_oqildi_v1 orqali qo'yiladi (yangi yozuvchi RPC YO'Q); shuning uchun arxitekturadagi t2_suhbat_oqilgan
-- kursor jadvali bu bo'lakda YARATILMAYDI (bo'sh jadval = 1-2 MB/yil behuda; Free 500 MB byudjeti, §6.8).
--
-- Holat adapteri (umumiy: yuborildi | korildi):
--   zanjir qadam 'navbat' -> yuborildi; taqdim yuborilgan -> yuborildi, ko_rilmoqda -> korildi;
--   murojaat ochiq -> yuborildi; xat yuborilgan -> yuborildi, olindi -> korildi; izoh faol -> yuborildi;
--   topshiriq berildi/bajarildi -> yuborildi, qabul_qilindi/bajarilmoqda/qaytarildi -> korildi.
-- Ruxsat: t2_require_permission_v2(company.read) = kompaniyaning faol a'zosi (yoki platforma superadmini); qaror tugmalari
-- (tasdiqlash/rad) faqat hujjat aylanishi «qaror» rollariga (superadmin, admin, boss, rahbar, director, pto, buyurtmachi, inspektor)
-- ko'rsatiladi (_t2_hujjat_azo bilan bir xil); dala rollari (usta, brigadir, haydovchi) faqat o'zlariga biriktirilgan topshiriqni ko'radi.
-- Boshqa tenantdan KELGAN kartalar (taqdim, murojaat, xat, izoh, tashqi topshiriq) qabul qiluvchi kompaniyaga manzillangani uchun
-- ko'rinadi (t2_hujjat_kiruvchi_v1 bilan bir xil); obyekt doirasi (_t2_obyekt_doira_ok) faqat o'z tenantidagi obyektlarga qo'llanadi.
-- Bu RPC hech narsa qaror qilmaydi: kartadagi tugmalar mavjud oqimlarga (hujjat aylanishi, taqdimlar, murojaatlar, topshiriqlar) yo'naltiradi.
--
-- YILLIK HAJM BAHOSI [T, o'lchanmagan]: yangi jadval YO'Q -> 0 MB/yil. Faqat bitta qisman indeks t2_izoh_egasi_faol_idx:
-- tomonlararo faol izoh ~2-5 ming qator/yil x ~40 B = <1 MB/yil (hal qilingan izoh indeksdan chiqadi).
-- So'rov narxi: har manba <=100 qator (indeksli), jami <=700 qator sortlanadi; o'qilmaganlar <=500 ta.

create index if not exists t2_izoh_egasi_faol_idx on public.t2_izoh (egasi_kompaniya_id, id desc)
  where holat = 'faol' and aloqa_id is not null;

create or replace function public.t2_kutilmoqda_v1(
  p_kompaniya_id bigint, p_actor_id bigint, p_limit integer default 50, p_offset integer default 0, p_obyekt_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_off integer := least(greatest(coalesce(p_offset, 0), 0), 500);
  v_rol text; v_qaror boolean; v_dala boolean;
  v_qator jsonb; v_jami integer; v_oqilmagan integer;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.read');
  select a.rol into v_rol from public.t2_azolik a
   where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol';
  v_qaror := public.t2_platforma_superadmin(p_actor_id)
             or coalesce(v_rol in ('superadmin','admin','boss','rahbar','director','pto','buyurtmachi','inspektor'), false);
  v_dala := coalesce(v_rol in ('usta','brigadir','haydovchi'), false);

  with ok as (
    select o.entity_jadval, o.entity_id, array_agg(b.id order by b.id) as idlar
      from (select x.id, x.outbox_id from public.t2_bildirishnoma x
             where x.foydalanuvchi_id = p_actor_id and x.oqildi is null
               and (x.kompaniya_id is null or x.kompaniya_id = p_kompaniya_id)
             order by x.id desc limit 500) b
      join public.t2_outbox o on o.id = b.outbox_id
     group by o.entity_jadval, o.entity_id
  ),
  u as (
    (select 'tasdiq'::text as tur, 't2_hujjat_zanjir'::text as manba_jadval, z.id as manba_id, z.obyekt_id,
            left(z.sarlavha, 200) as sarlavha, k.nom as kimdan, s.muddat, 'yuborildi'::text as holat,
            case when v_qaror then '["ochish","tasdiqlash","rad","izoh"]'::jsonb else '["ochish"]'::jsonb end as amallar,
            null::numeric as summa, z.yaratildi as yaratilgan
       from public.t2_hujjat_zanjir_qadam s
       join public.t2_hujjat_zanjir z on z.id = s.zanjir_id and z.holat = 'jarayonda'
       join public.t2_kompaniya k on k.id = z.kompaniya_id
      where s.kompaniya_id = p_kompaniya_id and s.holat = 'navbat'
        and (z.obyekt_id is null or z.kompaniya_id <> p_kompaniya_id or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, z.obyekt_id))
      order by z.id desc limit 100)
    union all
    (select 'imzo', 't2_tomon_taqdim', t.id, t.obyekt_id, left(t.nom, 200), k.nom, null::date,
            case when t.holat = 'ko_rilmoqda' then 'korildi' else 'yuborildi' end,
            case when v_qaror then '["ochish","tasdiqlash","rad","izoh"]'::jsonb else '["ochish"]'::jsonb end,
            t.summa, t.taqdim_vaqti
       from public.t2_tomon_taqdim t
       join public.t2_kompaniya k on k.id = t.taqdim_etuvchi_kompaniya_id
      where t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.holat in ('yuborilgan','ko_rilmoqda')
      order by t.taqdim_vaqti desc limit 100)
    union all
    (select 'javob', 't2_tomon_murojaat', r.id, r.obyekt_id, left(r.sarlavha, 200), k.nom, r.muddat, 'yuborildi',
            '["ochish","javob"]'::jsonb, null::numeric, r.yaratildi
       from public.t2_tomon_murojaat r
       join public.t2_kompaniya k on k.id = r.beruvchi_kompaniya_id
      where r.ijrochi_kompaniya_id = p_kompaniya_id and r.holat = 'ochiq'
      order by r.id desc limit 100)
    union all
    (select 'javob', 't2_xat', x.id, x.obyekt_id, left(x.mavzu, 200), k.nom, x.javob_muddati,
            case when x.holat = 'olindi' then 'korildi' else 'yuborildi' end,
            '["ochish","javob"]'::jsonb, null::numeric, x.yaratildi
       from public.t2_xat x
       join public.t2_kompaniya k on k.id = x.kompaniya_id
      where x.qabul_kompaniya_id = p_kompaniya_id and x.holat in ('yuborilgan','olindi')
      order by x.id desc limit 100)
    union all
    (select 'javob', 't2_izoh', i.id, null::bigint, left(i.matn, 200), k.nom, null::date, 'yuborildi',
            '["ochish","izoh"]'::jsonb, null::numeric, i.yaratildi
       from public.t2_izoh i
       join public.t2_kompaniya k on k.id = i.kompaniya_id
      where i.egasi_kompaniya_id = p_kompaniya_id and i.kompaniya_id <> p_kompaniya_id
        and i.holat = 'faol' and i.aloqa_id is not null and i.yaratildi > now() - interval '90 days'
      order by i.id desc limit 100)
    union all
    (select 'yuklash', 't2_topshiriq', t.id, t.obyekt_id, left(t.sarlavha, 200), k.nom, t.muddat,
            case when t.holat = 'berildi' then 'yuborildi' else 'korildi' end,
            case when t.holat = 'berildi' then '["ochish","qabul"]'::jsonb else '["ochish","yuklash"]'::jsonb end,
            null::numeric, t.yaratildi
       from public.t2_topshiriq t
       join public.t2_kompaniya k on k.id = t.kompaniya_id
      where t.ijrochi_kompaniya_id = p_kompaniya_id
        and t.holat in ('berildi','qabul_qilindi','bajarilmoqda','qaytarildi')
        and (not v_dala or t.ijrochi_foydalanuvchi_id = p_actor_id)
        and (t.obyekt_id is null or t.kompaniya_id <> p_kompaniya_id or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, t.obyekt_id))
      order by t.id desc limit 100)
    union all
    (select 'tasdiq', 't2_topshiriq', t.id, t.obyekt_id, left(t.sarlavha, 200), k.nom, t.muddat, 'yuborildi',
            case when v_qaror then '["ochish","tasdiqlash"]'::jsonb else '["ochish"]'::jsonb end,
            null::numeric, t.yangilandi
       from public.t2_topshiriq t
       join public.t2_kompaniya k on k.id = t.ijrochi_kompaniya_id
      where t.kompaniya_id = p_kompaniya_id and t.holat = 'bajarildi' and not v_dala
        and (t.obyekt_id is null or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, t.obyekt_id))
      order by t.id desc limit 100)
  ),
  j as (
    select u.*, ok.idlar,
           row_number() over (order by (u.muddat is null), u.muddat, u.summa desc nulls last, u.yaratilgan desc, u.manba_jadval, u.manba_id, u.tur) as rn,
           count(*) over () as jami, count(ok.idlar) over () as oqilmagan
      from u left join ok on ok.entity_jadval = u.manba_jadval and ok.entity_id = u.manba_id
     where p_obyekt_id is null or u.obyekt_id = p_obyekt_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'tur', j.tur, 'manba_jadval', j.manba_jadval, 'manba_id', j.manba_id, 'obyekt_id', j.obyekt_id,
           'sarlavha', j.sarlavha, 'kimdan', j.kimdan, 'muddat', j.muddat, 'holat', j.holat, 'amallar', j.amallar,
           'summa', j.summa, 'yaratilgan', j.yaratilgan, 'kechikkan', j.muddat is not null and j.muddat < current_date,
           'oqilmagan', j.idlar is not null, 'bildirishnoma_idlar', coalesce(to_jsonb(j.idlar), '[]'::jsonb)) order by j.rn), '[]'::jsonb),
         coalesce(max(j.jami), 0), coalesce(max(j.oqilmagan), 0)
    into v_qator, v_jami, v_oqilmagan
    from j where j.rn > v_off and j.rn <= v_off + v_lim;
  return jsonb_build_object('ok', true, 'qatorlar', v_qator, 'jami', v_jami, 'oqilmagan', v_oqilmagan);
end $$;

revoke all on function public.t2_kutilmoqda_v1(bigint, bigint, integer, integer, bigint) from public, anon, authenticated;
grant execute on function public.t2_kutilmoqda_v1(bigint, bigint, integer, integer, bigint) to service_role;
comment on function public.t2_kutilmoqda_v1(bigint, bigint, integer, integer, bigint)
  is 'versiya: texnik. S1 Sizdan kutilmoqda: faqat o''qish, t2_qator o''qilmaydi; imzo/tasdiq/javob/yuklash kartalari (UNION), ruxsat company.read.';
