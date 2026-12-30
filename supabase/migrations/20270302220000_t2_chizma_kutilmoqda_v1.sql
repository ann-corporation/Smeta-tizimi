-- 20270302220000 - CHIZMA: PUDRATCHI «BUYURTMACHI TASDIG'I KUTILMOQDA»NI KO'RADI + VARAQ BELGISI BO'YICHA TA'SIR ISHLARI.
-- QO'LLANMAGAN: egasi tasdig'i bilan alohida qo'llanadi. Faqat additiv: ikkita O'QISH funksiyasi, jadval/ustun/indeks/yozuv yo'q.
--
-- 1) t2_chizma_kutilmoqda_v1. Ko'rinish qoidasi O'ZGARMAYDI (20270221100000: taqdim yo'q = revizya ham, fayl ham yo'q). Tasdiq kutilayotgan
--    revizyaning faqat VARAQ NOMI, REVIZYA RAQAMI va SANASI beriladi - ro'yxat javobiga aralashmaydi (alohida funksiya), shuning uchun
--    joriy revizya hisobi, bog'lash (t2_chizma_boglash_v1) va fayl yo'li (t2_chizma_fayl_ol_v1) avvalgidek. Kim ko'radi: loyihachi tasdiqdan keyin
--    yetkaziladigan tomon deb tanlagan (kutilgan_aloqalar) faol aloqadagi kompaniya. Fayl, hujjat id, o'zgarish izohi, takliflar, tasdiqlovchi BERILMAYDI.
-- 2) t2_chizma_tasir_belgi_v1. Ta'sir kartasi: shu varaq belgisi (masalan KJ-12) bo'yicha smetadan topilgan ishlar va bajarilgan hajmi. Tizim TAXMIN QILMAYDI:
--    manba faqat (a) nomida belgi aniq turgan smeta bo'limi (moslikni mavjud lib/loyiha-smeta qoidasi aniqlaydi, bu yerga bo'lim id keladi),
--    (b) t2_loyiha_varaq_xarita (PTO eslab qoldirgan varaq -> bo'lim), (c) t2_loyiha_moslik (tasdiqlangan loyiha miqdori -> qator). Narx/summa o'qilmaydi.
--    Ruxsat: obyekt egasining o'zi, yoki obyekt_holat ruxsati berilgan tomon va obyekt egasi shu varaqni olgan bo'lsa (20270302120000 qoidasi);
--    bajarilgan hajm begona tomonga faqat `fakt` ruxsati bilan - aks holda NULL (0 emas) va fakt_ochiq = false.
-- Rollback: *.rollback.sql. Acceptance: *.acceptance.sql.
begin;
set local lock_timeout = '3s';

do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_chizma_revizya' and column_name = 'kutilgan_aloqalar')
     or to_regprocedure('public._t2_chizma_revizya_kor(bigint,bigint)') is null then
    raise exception '20270302220000: avval 20270221100000_t2_chizma_ishga_ruxsat_v1 qo''llanishi kerak';
  end if;
  if to_regclass('public.t2_loyiha_varaq_xarita') is null or to_regclass('public.t2_loyiha_moslik') is null then
    raise exception '20270302220000: avval 20261216610000_t2_loyiha_varaq_xarita_v1 qo''llanishi kerak';
  end if;
end $$;

create or replace function public.t2_chizma_kutilmoqda_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select coalesce(jsonb_agg(jsonb_build_object('toplam_id', x.toplam_id, 'bosqich', x.bosqich, 'marka', x.marka, 'varaq', x.varaq, 'nom', x.nom,
           'revizya', x.revizya, 'sana', x.ruxsat_vaqti, 'egasi_nom', x.egasi_nom,
           'obyekt_id', case when x.obyekt_ochiq then x.obyekt_id end,
           'obyekt_nom', case when x.obyekt_ochiq then (select o.nom from public.t2_obyekt o where o.id = x.obyekt_id) end) order by x.marka, x.varaq, x.revizya), '[]'::jsonb)
    into v
    from (
      select distinct on (r.id) t.id as toplam_id, t.bosqich, t.marka, t.varaq, t.nom, t.obyekt_id, r.revizya, r.ruxsat_vaqti,
             (select k.nom from public.t2_kompaniya k where k.id = t.kompaniya_id) as egasi_nom,
             -- Obyekt nomi faqat bu kompaniyaga allaqachon ma'lum bo'lsa.
             (exists (select 1 from public.t2_obyekt o where o.id = t.obyekt_id and (o.kompaniya_id = p_kompaniya_id
                        or public.t2_tomon_ruxsat_bor(p_kompaniya_id, o.kompaniya_id, 'obyekt_holat', 'korish', o.id)))
              or public._t2_chizma_oluvchi(p_kompaniya_id, t.id)) as obyekt_ochiq
        from public.t2_tomon_aloqa a
        join public.t2_chizma_toplam t on t.holat = 'faol' and t.kompaniya_id = public._t2_tomon_qarshi(a, p_kompaniya_id)
        join public.t2_chizma_revizya r on r.toplam_id = t.id and r.holat = 'ruxsat' and r.buyurtmachi_aloqa_id is not null and a.id = any (r.kutilgan_aloqalar)
       where a.holat = 'faol' and (a.taklif_kompaniya_id = p_kompaniya_id or a.qabul_kompaniya_id = p_kompaniya_id) and t.kompaniya_id <> p_kompaniya_id
         -- so'rov hozir buyurtmachida (qaytarilgan, rad etilgan yoki almashtirilgan so'rov «kutilmoqda» emas)
         and exists (select 1 from public.t2_tomon_taqdim b where b.aloqa_id = r.buyurtmachi_aloqa_id and b.manba_jadval = 't2_chizma_revizya' and b.manba_id = r.id
                      and b.holat in ('yuborilgan', 'ko_rilmoqda'))
         -- shu yoki undan yuqori revizya menga allaqachon yetgan bo'lsa - ro'yxatda o'zi bor
         and not exists (select 1 from public.t2_tomon_taqdim q join public.t2_chizma_revizya e on e.id = q.manba_id
                          where q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q.manba_jadval = 't2_chizma_revizya' and q.holat <> 'qaytarilgan'
                            and e.toplam_id = t.id and e.holat = 'ruxsat' and e.revizya >= r.revizya)
       order by r.id limit 200) x
   where p_obyekt_id is null or (x.obyekt_ochiq and x.obyekt_id = p_obyekt_id);
  return jsonb_build_object('ok', true, 'kutilmoqda', v);
end $$;

-- p_bolim_idlar bo'sh: faqat faol smeta bo'limlari ro'yxati (id, nom) - mijoz belgini aniq solishtiradi. Berilsa - topilgan ishlar.
create or replace function public.t2_chizma_tasir_belgi_v1(p_actor_id bigint, p_kompaniya_id bigint, p_revizya_id bigint, p_belgi text, p_bolim_idlar bigint[])
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r public.t2_chizma_revizya; t public.t2_chizma_toplam; v_egasi bigint; v_fakt boolean; v_belgi text := upper(btrim(coalesce(p_belgi, ''))); v_jami integer; v_qator jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into r from public.t2_chizma_revizya where id = p_revizya_id;
  select * into t from public.t2_chizma_toplam where id = r.toplam_id;
  if t.id is null or not public._t2_chizma_revizya_kor(p_kompaniya_id, p_revizya_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Revizya topilmadi');
  end if;
  if length(v_belgi) not between 1 and 40 then return jsonb_build_object('ok', false, 'code', 'BELGI', 'error', 'Varaq belgisi kerak'); end if;
  if cardinality(p_bolim_idlar) > 100 then return jsonb_build_object('ok', false, 'code', 'KOP', 'error', 'Ko''pi bilan 100 ta bo''lim'); end if;
  select o.kompaniya_id into v_egasi from public.t2_obyekt o where o.id = t.obyekt_id;
  if v_egasi is null or not (v_egasi = p_kompaniya_id
       or (public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_egasi, 'obyekt_holat', 'korish', t.obyekt_id) and public._t2_chizma_oluvchi(v_egasi, t.id))) then
    return jsonb_build_object('ok', true, 'yopiq', true, 'oz_obyekt', false, 'fakt_ochiq', false, 'jami', null, 'bolimlar', '[]'::jsonb, 'qatorlar', '[]'::jsonb);
  end if;
  v_fakt := v_egasi = p_kompaniya_id or public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_egasi, 'fakt', 'korish', t.obyekt_id);
  if p_bolim_idlar is null then
    return jsonb_build_object('ok', true, 'yopiq', false, 'oz_obyekt', v_egasi = p_kompaniya_id, 'fakt_ochiq', v_fakt, 'jami', null, 'qatorlar', '[]'::jsonb,
      'bolimlar', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'nom', q.nom) order by q.tartib, q.id)
        from (select q1.id, q1.nom, q1.tartib from public.t2_qator q1
               where q1.obyekt_id = t.obyekt_id and q1.tur = 'rz' and q1.versiya_holat = 'faol' and length(btrim(coalesce(q1.nom, ''))) > 0
               order by q1.tartib, q1.id limit 1000) q), '[]'::jsonb));
  end if;
  with recursive q as materialized (
    select q1.id, q1.ota_id, q1.tur, q1.kod, q1.nom, q1.birlik, q1.tartib from public.t2_qator q1
     where q1.obyekt_id = t.obyekt_id and q1.versiya_holat = 'faol' and q1.tur in ('rz', 'bl')
  ), ildiz as (
    select q.id, 'belgi'::text as manba, 1 as ustun from q where q.tur = 'rz' and q.id = any (p_bolim_idlar)
    union all
    select q.id, 'xarita', 2 from q join public.t2_loyiha_varaq_xarita x on x.bolim_qator_id = q.id
     where x.kompaniya_id = v_egasi and x.obyekt_id = t.obyekt_id and upper(btrim(x.varaq)) = v_belgi
    union all
    select q.id, 'miqdor', 3 from q join public.t2_loyiha_moslik s on s.qator_id = q.id and s.kompaniya_id = v_egasi
      join public.t2_loyiha_miqdor m on m.id = s.miqdor_id and m.kompaniya_id = v_egasi and m.obyekt_id = t.obyekt_id
     where q.tur = 'bl' and upper(btrim(m.varaq)) = v_belgi and m.holat = 'tasdiqlangan' and not m.eskirgan
  ), daraxt as (
    select i.id, i.manba, i.ustun, 0 as d from ildiz i
    union all
    select c.id, e.manba, e.ustun, e.d + 1 from daraxt e join q c on c.ota_id = e.id where e.d < 12 and e.manba <> 'miqdor'
  ), ish as (
    select distinct on (q.id) q.id, q.ota_id, q.kod, q.nom, q.birlik, q.tartib, e.manba from daraxt e join q on q.id = e.id and q.tur = 'bl' order by q.id, e.ustun
  ), bir as (select * from ish order by tartib, id limit 300)
  select (select count(*) from ish), coalesce(jsonb_agg(jsonb_build_object('qator_id', b.id, 'kod', b.kod, 'nom', b.nom, 'birlik', b.birlik, 'manba', b.manba,
           'bolim', (with recursive ota as (
                       select q2.id, q2.ota_id, q2.tur, q2.nom, 0 as d from q q2 where q2.id = b.ota_id
                       union all select p.id, p.ota_id, p.tur, p.nom, o.d + 1 from q p join ota o on p.id = o.ota_id where o.d < 12)
                     select o.nom from ota o where o.tur = 'rz' order by o.d limit 1),
           'fakt_hajm', case when v_fakt then (select h.fakt_hajm from public.t2_qator_holat h where h.qator_id = b.id limit 1) end) order by b.tartib, b.id), '[]'::jsonb)
    into v_jami, v_qator from bir b;
  return jsonb_build_object('ok', true, 'yopiq', false, 'oz_obyekt', v_egasi = p_kompaniya_id, 'fakt_ochiq', v_fakt, 'jami', v_jami, 'bolimlar', '[]'::jsonb, 'qatorlar', v_qator);
end $$;

comment on function public.t2_chizma_kutilmoqda_v1(bigint,bigint,bigint) is 'versiya: texnik - t2_qator o''qilmaydi. Buyurtmachi tasdig''ini kutayotgan revizya: faqat varaq nomi, raqami, sanasi (faylsiz).';
comment on function public.t2_chizma_tasir_belgi_v1(bigint,bigint,bigint,text,bigint[]) is 'versiya: versiya - faqat versiya_holat = faol qatorlar (kod, nom, birlik) va fakt hajmi; narx/summa o''qilmaydi.';

revoke all on function public.t2_chizma_kutilmoqda_v1(bigint,bigint,bigint), public.t2_chizma_tasir_belgi_v1(bigint,bigint,bigint,text,bigint[]) from public, anon, authenticated;
grant execute on function public.t2_chizma_kutilmoqda_v1(bigint,bigint,bigint), public.t2_chizma_tasir_belgi_v1(bigint,bigint,bigint,text,bigint[]) to service_role;
commit;
