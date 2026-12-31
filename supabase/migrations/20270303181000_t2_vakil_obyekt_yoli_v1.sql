-- 20270303181000 - BUYURTMACHI TAYINLAGAN TEXNADZOR: obyektda oxirigacha ishlaydi.
-- Oldin: vakolat (t2_tomon_vakolat) bor texnadzor faqat qaror chiqara olardi; obyekti ro'yxatda yo'q, tekshiruv OBYEKT_YOPIQ, predpisaniya OBYEKT_BEGONA,
--   AOSR/F-2 tekshiruvi TOPILMADI, AOSR fotosi yopiq edi. Endi shu ekranlar vakolat orqali ham ishlaydi.
-- Doira o'zgarmaydi: har o'qish va yozuvda vakolat (faol) VA buyurtmachining pudratchidan olgan amaldagi ruxsati (kesishma) tekshiriladi; vakolat bekor bo'lsa hammasi darrov yopiladi.
-- Predpisaniya/remark ijrochisi - obyekt egasi (pudratchi), beruvchisi - vakil. Shartnoma va F-2 summasi, akt-sverka vakilga berilmaydi. AOSR/F-2 bo'yicha yakuniy so'z buyurtmachida qoladi.
-- Vakil yozgan murojaatda buyurtmachi ham tomon: ko'radi, yopadi, bekor qiladi. Vakolat bekor bo'lsa vakil o'sha murojaatdan chiqadi, pudratchi esa javob bera oladi (AOSR qabuli qulflanib qolmaydi).
-- Xabar: murojaat hodisasi murojaatning ikki tomoniga boradi (oldin faqat aloqaning qarshi tomoniga - vakil yozganda pudratchi bilmay qolardi).
-- Jadval o'zgarmaydi, pul formulasi o'zgarmaydi. Usul: JONLI ta'rif ichida aniq satr almashtiriladi (precedent 20270227110000).
-- versiya: texnik (t2_qator o'qilmaydi)
begin;
set local lock_timeout = '3s';

do $chk$
declare f text;
begin
  foreach f in array array['public._t2_tomon_pulsiz_mi_v1(bigint,bigint)',
    'public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer)',
    'public._t2_tomon_ruxsat_togri(bigint,bigint,text,text,bigint)',
    'public._t2_vakolat_amalda_v1(bigint)'] loop
    if to_regprocedure(f) is null then raise exception 'VAKIL-YOL: % topilmadi', f; end if;
  end loop;
end $chk$;

-- Vakil (texnadzor) buyurtmachi bilan aloqasi orqali tayinlangan obyektning EGASI (pudratchi). Vakolat, aloqa yoki buyurtmachining o'z ruxsati so'nsa -> NULL.
create or replace function public._t2_vakil_egasi_v1(p_vakil bigint, p_aloqa_id bigint, p_obyekt_id bigint)
returns bigint language sql stable security definer set search_path = public, pg_temp as $fn$
  select o.kompaniya_id
    from public.t2_tomon_vakolat v
    join public.t2_tomon_aloqa a on a.id = v.aloqa_id and a.holat = 'faol'
    join public.t2_obyekt o on o.id = v.obyekt_id and o.holat = 'faol'
   where v.holat = 'faol' and v.vakil_kompaniya_id = p_vakil and v.aloqa_id = p_aloqa_id and v.obyekt_id = p_obyekt_id and o.kompaniya_id <> p_vakil and public._t2_vakolat_amalda_v1(v.id)
     and public.t2_tomon_ruxsat_bor(p_vakil, o.kompaniya_id, 'obyekt_holat', 'korish', o.id)
   limit 1
$fn$;

-- Shu taqdim MENGA yuborilganmi: bevosita yoki buyurtmachi nomidan (amaldagi vakolat VA buyurtmachining amaldagi ruxsati doirasida).
create or replace function public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id bigint, p_t public.t2_tomon_taqdim)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select coalesce(p_t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id, false) or exists (
    select 1 from public.t2_tomon_vakolat v join public.t2_tomon_aloqa a on a.id = v.aloqa_id and a.holat = 'faol'
     where v.holat = 'faol' and v.vakil_kompaniya_id = p_kompaniya_id and v.beruvchi_kompaniya_id = p_t.qabul_qiluvchi_kompaniya_id
       and v.obyekt_id = p_t.obyekt_id and p_t.resurs = any (v.resurslar) and p_t.holat <> 'qaytarilgan' and public._t2_vakolat_amalda_v1(v.id)
       and public._t2_tomon_ruxsat_togri(v.beruvchi_kompaniya_id, p_t.taqdim_etuvchi_kompaniya_id, p_t.resurs, 'korish', p_t.obyekt_id))
$fn$;

-- Vakilga ko'rinadigan F-2/AOSR taqdimlari (id lar). p_kutayotgan: faqat hali texnik qaror chiqarilmaganlari. O'ziga bevosita yuborilgan nusxasi bor akt takrorlanmaydi.
create or replace function public._t2_vakil_taqdimlar_v1(p_vakil bigint, p_kutayotgan boolean)
returns bigint[] language sql stable security definer set search_path = public, pg_temp as $fn$
  select coalesce(array_agg(distinct t.id), '{}'::bigint[])
    from public.t2_tomon_vakolat v
    join public.t2_tomon_taqdim t on t.qabul_qiluvchi_kompaniya_id = v.beruvchi_kompaniya_id and t.obyekt_id = v.obyekt_id and t.resurs = any (v.resurslar) and t.resurs in ('f2', 'aosr')
   where v.holat = 'faol' and v.vakil_kompaniya_id = p_vakil and t.holat in ('yuborilgan', 'ko_rilmoqda', 'tuzatish', 'qabul', 'rad')
     and public._t2_tomon_qabul_tomoni_v1(p_vakil, t)
     and not exists (select 1 from public.t2_tomon_taqdim d where d.manba_jadval = t.manba_jadval and d.manba_id = t.manba_id and d.qabul_qiluvchi_kompaniya_id = p_vakil and d.holat <> 'qaytarilgan')
     and (not p_kutayotgan or (t.holat in ('yuborilgan', 'ko_rilmoqda') and v.amallar && array['texnik_qaror', 'qaror']
          and not exists (select 1 from public.t2_nazorat_qaror e where e.taqdim_id = t.id and e.kompaniya_id = p_vakil)))
$fn$;

-- Vakolat bilan tayinlangan obyektlar (t2_zakazchik_obyektlar_v2 ro'yxatiga qo'shiladi). Shartnoma va F-2 summasi berilmaydi: vakil buyurtmachi emas.
create or replace function public._t2_vakil_obyektlar_v1(p_kompaniya_id bigint, p_obyekt_id bigint, p_bor jsonb)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $fn$
  select coalesce(jsonb_agg(jsonb_build_object(
           'aloqa_id', v.aloqa_id, 'qarshi_kompaniya_id', k.id, 'qarshi_nom', k.nom, 'qarshi_rol', 'bosh_pudratchi',
           'obyekt_id', o.id, 'obyekt_nom', o.nom, 'shartnoma', null, 'f2', null,
           'vakil', true, 'nomidan_kompaniya_id', b.id, 'nomidan_nom', b.nom,
           'kutayotgan_taqdim', (select count(*) from public.t2_tomon_taqdim q where q.obyekt_id = o.id and q.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, true))::bigint[]))
         ) order by k.nom, o.nom), '[]'::jsonb)
    from public.t2_tomon_vakolat v
    join public.t2_obyekt o on o.id = v.obyekt_id
    join public.t2_kompaniya k on k.id = o.kompaniya_id
    join public.t2_kompaniya b on b.id = v.beruvchi_kompaniya_id
   where v.holat = 'faol' and v.vakil_kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or v.obyekt_id = p_obyekt_id)
     and public._t2_vakil_egasi_v1(p_kompaniya_id, v.aloqa_id, v.obyekt_id) is not null
     and not exists (select 1 from jsonb_array_elements(p_bor) y where (y->>'obyekt_id')::bigint = o.id)
$fn$;

-- Murojaat kimning nomidan yozilgan (vakil yozganda - uni tayinlagan buyurtmachi): aloqaning beruvchi ham, ijrochi ham bo'lmagan tomoni. Oddiy murojaatda NULL.
create or replace function public._t2_murojaat_nomidan_v1(p_m public.t2_tomon_murojaat)
returns bigint language sql stable security definer set search_path = public, pg_temp as $fn$
  select case when a.taklif_kompaniya_id not in (p_m.beruvchi_kompaniya_id, p_m.ijrochi_kompaniya_id) then a.taklif_kompaniya_id
              when a.qabul_kompaniya_id not in (p_m.beruvchi_kompaniya_id, p_m.ijrochi_kompaniya_id) then a.qabul_kompaniya_id end
    from public.t2_tomon_aloqa a where a.id = p_m.aloqa_id and p_m.beruvchi_kompaniya_id <> p_m.ijrochi_kompaniya_id
$fn$;

-- Shu kompaniya murojaatning tomonimi. Vakil yozganida: pudratchi va buyurtmachi doim, vakilning o'zi - faqat vakolati va buyurtmachining ruxsati amalda bo'lsa.
create or replace function public._t2_murojaat_tomoni_v1(p_kompaniya_id bigint, p_m public.t2_tomon_murojaat)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select coalesce(case
    when n.id is null then p_kompaniya_id in (p_m.beruvchi_kompaniya_id, p_m.ijrochi_kompaniya_id)
    when p_kompaniya_id in (p_m.ijrochi_kompaniya_id, n.id) then true
    when p_kompaniya_id = p_m.beruvchi_kompaniya_id then exists (
      select 1 from public.t2_tomon_vakolat v join public.t2_tomon_aloqa a on a.id = v.aloqa_id and a.holat = 'faol' join public.t2_obyekt o on o.id = v.obyekt_id
       where v.holat = 'faol' and v.vakil_kompaniya_id = p_kompaniya_id and v.beruvchi_kompaniya_id = n.id and v.obyekt_id = p_m.obyekt_id and public._t2_vakolat_amalda_v1(v.id)
         and exists (select 1 from unnest(v.resurslar) r where public._t2_tomon_ruxsat_togri(n.id, o.kompaniya_id, r, 'korish', o.id))) end, false)
    from (select public._t2_murojaat_nomidan_v1(p_m) as id) n
$fn$;

-- Murojaat bo'yicha yozishma ochiqmi: oddiy murojaatda o'z aloqasi, vakil yozganida buyurtmachi va pudratchi aloqasi (vakil ketsa ham pudratchi javob bera oladi).
create or replace function public._t2_murojaat_aloqa_faol_v1(p_m public.t2_tomon_murojaat)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select exists (select 1 from public.t2_tomon_aloqa a where a.holat = 'faol' and case when n.id is null then a.id = p_m.aloqa_id
      else (a.taklif_kompaniya_id = n.id and a.qabul_kompaniya_id = p_m.ijrochi_kompaniya_id) or (a.qabul_kompaniya_id = n.id and a.taklif_kompaniya_id = p_m.ijrochi_kompaniya_id) end)
    from (select public._t2_murojaat_nomidan_v1(p_m) as id) n
$fn$;

-- Ro'yxat sharti: 'menga' - men bajaraman; 'mendan' - men (yoki mening vakilim) yozgan; NULL - ikkalasi.
create or replace function public._t2_murojaat_menda_v1(p_kompaniya_id bigint, p_m public.t2_tomon_murojaat, p_yonalish text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select public._t2_murojaat_tomoni_v1(p_kompaniya_id, p_m) and case p_yonalish when 'menga' then p_m.ijrochi_kompaniya_id = p_kompaniya_id
    when 'mendan' then p_m.ijrochi_kompaniya_id <> p_kompaniya_id or p_m.beruvchi_kompaniya_id = p_kompaniya_id else true end
$fn$;

-- Vakil qatnashgan murojaatlar (oddiy ikki tomonlisi emas) - ro'yxatlar uchun TO'PLAM bo'lib. Huquq har qatorda emas, (aloqa, tomonlar, obyekt, tur) bo'yicha BIR marta tekshiriladi:
-- _t2_murojaat_menda_v1 va _t2_murojaat_aloqa_faol_v1 faqat shu kalitlarga bog'liq. p_faol: faqat yozishmasi ochiqlari.
create or replace function public._t2_murojaat_vakil_idlar_v1(p_kompaniya_id bigint, p_yonalish text, p_faol boolean)
returns setof bigint language sql stable security definer set search_path = public, pg_temp as $fn$
  with m as materialized (
    select x.id, x.aloqa_id, x.beruvchi_kompaniya_id as b, x.ijrochi_kompaniya_id as i, coalesce(x.obyekt_id, 0) as o, x.turi
      from public.t2_tomon_murojaat x join public.t2_tomon_aloqa a on a.id = x.aloqa_id
     where (p_kompaniya_id in (x.beruvchi_kompaniya_id, x.ijrochi_kompaniya_id, a.taklif_kompaniya_id, a.qabul_kompaniya_id)
            and not (x.beruvchi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and x.ijrochi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id)))
  ), k as materialized (select min(m.id) as namuna, m.aloqa_id, m.b, m.i, m.o, m.turi from m group by m.aloqa_id, m.b, m.i, m.o, m.turi
  ), y as materialized (select k.* from k join public.t2_tomon_murojaat r on r.id = k.namuna
     where public._t2_murojaat_menda_v1(p_kompaniya_id, r, p_yonalish) and (not p_faol or public._t2_murojaat_aloqa_faol_v1(r)))
  select m.id from m join y on y.aloqa_id = m.aloqa_id and y.b = m.b and y.i = m.i and y.o = m.o and y.turi = m.turi
$fn$;

-- Hodisa xabarini kim oladi. Murojaat hodisasi - murojaat tomonlari (vakil yozganida: pudratchi va buyurtmachi); boshqasi - aloqaning qarshi tomoni.
create or replace function public._t2_tomon_hodisa_oluvchi_v1(p_murojaat_id bigint, p_kompaniya_id bigint, p_qarshi bigint)
returns bigint[] language sql stable security definer set search_path = public, pg_temp as $fn$
  select case
    when m.id is not null and m.beruvchi_kompaniya_id <> m.ijrochi_kompaniya_id then
      (select coalesce(array_agg(distinct x), '{}'::bigint[]) from unnest(array[m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id, public._t2_murojaat_nomidan_v1(m)]) x
        where x <> p_kompaniya_id and public._t2_murojaat_tomoni_v1(x, m))
    when p_qarshi is null then '{}'::bigint[] else array[p_qarshi] end
    from (select 1) z left join public.t2_tomon_murojaat m on m.id = p_murojaat_id
$fn$;

-- AOSR ga remark qanday yoziladi: 'qaror' - o'ziga yuborilgan (taqdim tuzatishga qaytadi); 'texnik' - qaror huquqi bor vakil (texnik qaror);
-- 'remark' - davlat nazorati, bevosita yoki buyurtmachi vakolati bilan (taqdim holatiga tegmaydi); NULL - faqat ko'rish vakolati, bank, investor, laboratoriya, subpudratchi, yetkazuvchi.
create or replace function public._t2_aosr_remark_rejim_v1(p_kompaniya_id bigint, p_t public.t2_tomon_taqdim)
returns text language sql stable security definer set search_path = public, pg_temp as $fn$
  select case when p_t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id then
      case when public._t2_tomon_rolim_v1(p_kompaniya_id, p_t.aloqa_id) = 'inspeksiya' then 'remark' when not public._t2_tomon_akt_qarorsiz_mi_v1(p_kompaniya_id, p_t.aloqa_id, 'aosr') then 'qaror' end
    else (select min(case when public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id) = 'inspeksiya' then 'remark' when v.amallar && array['texnik_qaror', 'qaror'] then 'texnik' end)
            from public.t2_tomon_vakolat v where v.vakil_kompaniya_id = p_kompaniya_id and v.beruvchi_kompaniya_id = p_t.qabul_qiluvchi_kompaniya_id and v.obyekt_id = p_t.obyekt_id
             and p_t.resurs = any (v.resurslar) and public._t2_vakolat_amalda_v1(v.id)) end
$fn$;

-- Vakilga: buyurtmachiga yuborilgan AOSR ning fotosi va laboratoriya bayonnomasi (faqat ko'rish).
create or replace function public._t2_vakil_hujjat_egasi_v1(p_actor_id bigint, p_document_id bigint)
returns bigint language sql stable security definer set search_path = public, pg_temp as $fn$
  select t.taqdim_etuvchi_kompaniya_id
    from public.t2_azolik z
    join public.t2_tomon_vakolat v on v.vakil_kompaniya_id = z.kompaniya_id and v.holat = 'faol' and 'aosr' = any (v.resurslar)
    join public.t2_tomon_taqdim t on t.qabul_qiluvchi_kompaniya_id = v.beruvchi_kompaniya_id and t.obyekt_id = v.obyekt_id
     and t.resurs = 'aosr' and t.manba_jadval = 't2_aosr' and t.holat in ('yuborilgan', 'ko_rilmoqda', 'qabul', 'tuzatish')
    join public.t2_tomon_aloqa a on a.id = t.aloqa_id and a.holat = 'faol'
   where z.foydalanuvchi_id = p_actor_id and z.holat = 'faol'
     and public._t2_tomon_qabul_tomoni_v1(z.kompaniya_id, t)
     and (exists (select 1 from public.t2_aosr_foto f where f.aosr_id = t.manba_id and f.document_id = p_document_id)
          or exists (select 1 from public.t2_lab_protokol_bog pb join public.t2_lab_protokol p on p.id = pb.protokol_id and p.holat <> 'bekor'
                      where pb.aosr_id = t.manba_id and p.fayl_document_id = p_document_id::text))
   order by t.id desc limit 1
$fn$;

do $mig$
declare d text; x record; n integer;
begin
  for x in select * from (values
    (1, 'public._t2_zakazchik_egasi_v1(bigint,bigint,bigint)', $q$_t2_vakil_egasi_v1$q$, null, 1, $q$     and public.t2_tomon_ruxsat_bor(p_kompaniya_id, o.kompaniya_id, 'obyekt_holat', 'korish', o.id)$q$,
      $q$     and public.t2_tomon_ruxsat_bor(p_kompaniya_id, o.kompaniya_id, 'obyekt_holat', 'korish', o.id)
  union all
  select z.eg from (select public._t2_vakil_egasi_v1(p_kompaniya_id, p_aloqa_id, p_obyekt_id) as eg) z where z.eg is not null$q$),
    (2, 'public.t2_zakazchik_sverka_v1(bigint,bigint,bigint,bigint)', $q$_t2_vakil_egasi_v1$q$, null, 1, $q$  if v_eg is null or public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, v_eg) then$q$,
      $q$  if v_eg is null or public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, v_eg) or public._t2_vakil_egasi_v1(p_kompaniya_id, p_aloqa_id, p_obyekt_id) is not null then$q$),
    (3, 'public.t2_zakazchik_hajm_v1(bigint,bigint,bigint,bigint,integer,integer)', $q$_t2_tomon_qabul_tomoni_v1$q$, null, 1, $q$t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.holat <> 'qaytarilgan'$q$,
      $q$public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, t) and t.holat <> 'qaytarilgan'$q$),
    (4, 'public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer)', $q$_t2_tomon_qabul_tomoni_v1$q$, null, 3, $q$t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.holat <> 'qaytarilgan'$q$,
      $q$public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, t) and t.holat <> 'qaytarilgan'$q$),
    (5, 'public.t2_nazorat_tekshiruv_yoz_v1(bigint,bigint,uuid,bigint,bigint,bigint,date,text,text,jsonb,text,boolean,integer)', $q$_t2_vakil_egasi_v1$q$, null, 1, $q$    v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);$q$,
      $q$    v_ij := coalesce(public._t2_vakil_egasi_v1(p_kompaniya_id, a.id, p_obyekt_id), public._t2_tomon_qarshi(a, p_kompaniya_id));$q$),
    (6, 'public.t2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)', $q$_t2_vakil_egasi_v1$q$, null, 1, $q$  v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);$q$,
      $q$  -- Buyurtmachi tayinlagan texnadzor: predpisaniya/remark buyurtmachiga emas, obyekt egasi bo'lgan pudratchiga ketadi.
  v_ij := coalesce(case when p_turi in ('predpisaniya', 'remark') then public._t2_vakil_egasi_v1(p_kompaniya_id, a.id, p_obyekt_id) end, public._t2_tomon_qarshi(a, p_kompaniya_id));$q$),
    (7, 'public.t2_nazorat_aosr_korik_v1(bigint,bigint,bigint)', $q$_t2_tomon_qabul_tomoni_v1$q$, null, 1, $q$(q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and q.qabul_qiluvchi_kompaniya_id <> p_kompaniya_id)$q$,
      $q$(q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and not public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, q))$q$),
    (8, 'public.t2_nazorat_f2_tekshiruv_v1(bigint,bigint,bigint,bigint)', $q$_t2_tomon_qabul_tomoni_v1$q$, null, 1, $q$(q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and q.qabul_qiluvchi_kompaniya_id <> p_kompaniya_id)$q$,
      $q$(q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and not public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, q))$q$),
    (9, 'public.t2_f2_aosr_qamrov_v1(bigint,bigint,bigint,bigint)', $q$_t2_tomon_qabul_tomoni_v1$q$, null, 1, $q$(q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and q.qabul_qiluvchi_kompaniya_id <> p_kompaniya_id)$q$,
      $q$(q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and not public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, q))$q$),
    (10, 'public.t2_aosr_dalil_v1(bigint,bigint,bigint)', $q$_t2_tomon_qabul_tomoni_v1$q$, null, 1, $q$t.manba_id = a.id and t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id)$q$,
      $q$t.manba_id = a.id and public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, t))$q$),
    (11, 'public.t2_nazorat_aosr_stol_v1(bigint,bigint,bigint,text,integer)', $q$_t2_vakil_taqdimlar_v1$q$, null, 1, $q$t.manba_jadval = 't2_aosr' and t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id$q$,
      $q$t.manba_jadval = 't2_aosr' and (t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id or t.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, false))::bigint[]))$q$),
    (12, 'public.t2_nazorat_aosr_stol_v1(bigint,bigint,bigint,text,integer)', $q$t2.qabul_qiluvchi_kompaniya_id = t.qabul_qiluvchi_kompaniya_id$q$, null, 1, $q$t2.qabul_qiluvchi_kompaniya_id = p_kompaniya_id$q$,
      $q$t2.qabul_qiluvchi_kompaniya_id = t.qabul_qiluvchi_kompaniya_id$q$),
    (13, 'public.t2_nazorat_aosr_stol_v1(bigint,bigint,bigint,text,integer)', $q$vakil_qarori$q$, null, 1, $q$t.nom, t.obyekt_id, t.holat, t.taqdim_vaqti,$q$,
      $q$t.nom, t.obyekt_id, case when t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id or t.holat not in ('yuborilgan', 'ko_rilmoqda') then t.holat
             else coalesce((select case e.qaror when 'qabul' then 'qabul' when 'rad' then 'rad' else 'tuzatish' end /* vakil_qarori */ from public.t2_nazorat_qaror e where e.taqdim_id = t.id and e.kompaniya_id = p_kompaniya_id order by e.id desc limit 1), t.holat) end as holat, t.taqdim_vaqti,$q$),
    (14, 'public.t2_aosr_remark_yoz_v1(bigint,bigint,bigint,text,text,text,text,date,uuid)', $q$_t2_tomon_qabul_tomoni_v1$q$, null, 1, $q$or q.manba_jadval <> 't2_aosr' or q.qabul_qiluvchi_kompaniya_id <> p_kompaniya_id then$q$,
      $q$or q.manba_jadval <> 't2_aosr' or not public._t2_tomon_qabul_tomoni_v1(p_kompaniya_id, q) then$q$),
    (15, 'public.t2_aosr_remark_yoz_v1(bigint,bigint,bigint,text,text,text,text,date,uuid)', $q$FAQAT_KORISH$q$, null, 1, $q$  if q.holat not in ('yuborilgan', 'ko_rilmoqda', 'tuzatish') then$q$,
      $q$  if public._t2_aosr_remark_rejim_v1(p_kompaniya_id, q) is null then
    return jsonb_build_object('ok', false, 'code', 'FAQAT_KORISH', 'error', 'Sizga bu akt faqat ko''rish uchun ochilgan: remark yozish uchun buyurtmachi texnik qaror vakolatini bersin');
  end if;
  if q.holat not in ('yuborilgan', 'ko_rilmoqda', 'tuzatish') then$q$),
    (16, 'public.t2_aosr_remark_yoz_v1(bigint,bigint,bigint,text,text,text,text,date,uuid)', $q$t2_nazorat_qaror_v1$q$, null, 1, $q$    r := public.t2_tomon_qaror_v1(p_actor_id, p_kompaniya_id, q.id, 'tuzatish', btrim(p_sarlavha));$q$,
      $q$    -- Vakil taqdimni o'zi qaytarmaydi: texnik qarori 'tuzatish', yakuniy qaytarish buyurtmachida.
    -- Davlat nazorati qaror chiqarmaydi: faqat remark/predpisaniya yozadi, taqdim holati o'zgarmaydi.
    if public._t2_aosr_remark_rejim_v1(p_kompaniya_id, q) = 'remark' then r := jsonb_build_object('ok', true);
    elsif q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id then r := public.t2_tomon_qaror_v1(p_actor_id, p_kompaniya_id, q.id, 'tuzatish', btrim(p_sarlavha));
    else r := public.t2_nazorat_qaror_v1(p_actor_id, p_kompaniya_id, q.id, 'tuzatish', btrim(p_sarlavha)); end if;$q$),
    (17, 'public.t2_aosr_remark_yoz_v1(bigint,bigint,bigint,text,text,text,text,date,uuid)', $q$(select t.holat from public.t2_tomon_taqdim t where t.id = q.id)$q$, null, 1, $q$'taqdim_holat', 'tuzatish')$q$,
      $q$'taqdim_holat', (select t.holat from public.t2_tomon_taqdim t where t.id = q.id))$q$),
    (18, 'public.t2_nazorat_uy_v1(bigint,bigint)', $q$x.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, true))::bigint[])) and x.holat$q$, null, 1, $q$x.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and x.holat in ('yuborilgan','ko_rilmoqda') and x.obyekt_id is not null$q$,
      $q$(x.qabul_qiluvchi_kompaniya_id = p_kompaniya_id or x.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, true))::bigint[])) and x.holat in ('yuborilgan','ko_rilmoqda') and x.obyekt_id is not null$q$),
    (19, 'public.t2_nazorat_uy_v1(bigint,bigint)', $q$x.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, true))::bigint[])) and x.resurs = 'aosr'$q$, null, 1, $q$x.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and x.resurs = 'aosr'$q$,
      $q$(x.qabul_qiluvchi_kompaniya_id = p_kompaniya_id or x.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, true))::bigint[])) and x.resurs = 'aosr'$q$),
    (20, 'public.t2_nazorat_uy_v1(bigint,bigint)', $q$x.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, true))::bigint[])) and x.resurs = 'f2'$q$, null, 1, $q$x.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and x.resurs = 'f2'$q$,
      $q$(x.qabul_qiluvchi_kompaniya_id = p_kompaniya_id or x.id = any ((select public._t2_vakil_taqdimlar_v1(p_kompaniya_id, true))::bigint[])) and x.resurs = 'f2'$q$),
    (21, 'public.t2_zakazchik_obyektlar_v2(bigint,bigint,bigint,boolean)', $q$_t2_vakil_obyektlar_v1$q$, null, 1, $q$  return v_out;
end$q$,
      $q$  return v_out || public._t2_vakil_obyektlar_v1(p_kompaniya_id, p_obyekt_id, v_out);
end$q$),
    (22, 'public._t2_tomon_hodisa_outbox()', $q$_t2_tomon_hodisa_oluvchi_v1$q$, null, 1, $q$case when v_qarshi is null then '{}'::bigint[] else array[v_qarshi] end$q$,
      $q$public._t2_tomon_hodisa_oluvchi_v1(new.murojaat_id, new.kompaniya_id, v_qarshi)$q$),
    (23, 'public._t2_tomon_murojaat_olish(bigint,bigint,boolean)', $q$_t2_murojaat_tomoni_v1$q$, null, 1, $q$from public.t2_tomon_murojaat where id = p_id and (beruvchi_kompaniya_id = p_kompaniya_id or ijrochi_kompaniya_id = p_kompaniya_id);$q$,
      $q$from public.t2_tomon_murojaat x where x.id = p_id and public._t2_murojaat_tomoni_v1(p_kompaniya_id, x);$q$),
    (24, 'public._t2_tomon_murojaat_olish(bigint,bigint,boolean)', $q$_t2_murojaat_aloqa_faol_v1$q$, null, 1, $q$not exists (select 1 from public.t2_tomon_aloqa a where a.id = m.aloqa_id and a.holat = 'faol')$q$,
      $q$not public._t2_murojaat_aloqa_faol_v1(m)$q$),
    (25, 'public.t2_tomon_murojaat_qaror_v1(bigint,bigint,bigint,text,text)', $q$_t2_murojaat_nomidan_v1$q$, null, 1, $q$m.beruvchi_kompaniya_id <> p_kompaniya_id$q$,
      $q$p_kompaniya_id not in (m.beruvchi_kompaniya_id, coalesce(public._t2_murojaat_nomidan_v1(m), m.beruvchi_kompaniya_id))$q$),
    (26, 'public.t2_tomon_murojaat_bekor_v1(bigint,bigint,bigint,text)', $q$_t2_murojaat_nomidan_v1$q$, null, 1, $q$m.beruvchi_kompaniya_id <> p_kompaniya_id$q$,
      $q$p_kompaniya_id not in (m.beruvchi_kompaniya_id, coalesce(public._t2_murojaat_nomidan_v1(m), m.beruvchi_kompaniya_id)) or not public._t2_murojaat_tomoni_v1(p_kompaniya_id, m)$q$),
    (27, 'public.t2_tomon_murojaat_tafsilot_v1(bigint,bigint,bigint)', $q$_t2_murojaat_nomidan_v1$q$, null, 1, $q$'men_beruvchiman', m.beruvchi_kompaniya_id = p_kompaniya_id,$q$,
      $q$'men_beruvchiman', m.beruvchi_kompaniya_id = p_kompaniya_id or coalesce(public._t2_murojaat_nomidan_v1(m) = p_kompaniya_id, false),$q$),
    (28, 'public.t2_tomon_murojaat_royxat_v1(bigint,bigint,text,text,bigint,integer)', $q$_t2_murojaat_vakil_idlar_v1$q$, null, 1, $q$((p_yonalish = 'menga' and m.ijrochi_kompaniya_id = p_kompaniya_id) or (p_yonalish = 'mendan' and m.beruvchi_kompaniya_id = p_kompaniya_id)
         or (coalesce(p_yonalish, '') not in ('menga','mendan') and (m.ijrochi_kompaniya_id = p_kompaniya_id or m.beruvchi_kompaniya_id = p_kompaniya_id)))$q$,
      $q$((p_yonalish is distinct from 'mendan' and m.ijrochi_kompaniya_id = p_kompaniya_id)
         or (p_yonalish is distinct from 'menga' and m.beruvchi_kompaniya_id = p_kompaniya_id and exists (select 1 from public.t2_tomon_aloqa a where a.id = m.aloqa_id and p_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and m.ijrochi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id)))
         or m.id in (select public._t2_murojaat_vakil_idlar_v1(p_kompaniya_id, p_yonalish, false)))$q$),
    (29, 'public.t2_tomon_eslatmalar_v1(bigint,bigint,text,text,bigint,bigint,integer)', $q$_t2_murojaat_vakil_idlar_v1$q$, null, 2, $q$on a.id = m.aloqa_id and a.holat = 'faol'$q$,
      $q$on a.id = m.aloqa_id and p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id, a.taklif_kompaniya_id, a.qabul_kompaniya_id)
       and case when m.beruvchi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and m.ijrochi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) then a.holat = 'faol' else m.id in (select public._t2_murojaat_vakil_idlar_v1(p_kompaniya_id, null, true)) end$q$),
    (30, 'public.t2_tomon_eslatmalar_v1(bigint,bigint,text,text,bigint,bigint,integer)', $q$else m.id in (select public._t2_murojaat_vakil_idlar_v1(p_kompaniya_id, p_yonalish, true)) end$q$, null, 1, $q$((p_yonalish is null and p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id))
            or (p_yonalish = 'menga' and m.ijrochi_kompaniya_id = p_kompaniya_id) or (p_yonalish = 'mendan' and m.beruvchi_kompaniya_id = p_kompaniya_id))$q$,
      $q$case when m.beruvchi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and m.ijrochi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id)
              then (p_yonalish is distinct from 'mendan' and m.ijrochi_kompaniya_id = p_kompaniya_id) or (p_yonalish is distinct from 'menga' and m.beruvchi_kompaniya_id = p_kompaniya_id)
              else m.id in (select public._t2_murojaat_vakil_idlar_v1(p_kompaniya_id, p_yonalish, true)) end$q$),
    (31, 'public.t2_tomon_eslatmalar_v1(bigint,bigint,text,text,bigint,bigint,integer)', $q$then p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id) else true end$q$, null, 1, $q$m.holat in ('ochiq', 'bajarildi') and p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id)$q$,
      $q$m.holat in ('ochiq', 'bajarildi')
     and case when m.beruvchi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and m.ijrochi_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) then p_kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id) else true end$q$),
    (32, 'public.t2_nazorat_qabul_v1(bigint,bigint,bigint,bigint,integer,integer)', $q$_t2_murojaat_nomidan_v1$q$, null, 1, $q$((m.beruvchi_kompaniya_id = p_kompaniya_id and m.ijrochi_kompaniya_id = v_eg)$q$,
      $q$((p_kompaniya_id in (m.beruvchi_kompaniya_id, public._t2_murojaat_nomidan_v1(m)) and m.ijrochi_kompaniya_id = v_eg)$q$),
    (33, 'public.t2_nazorat_aosr_stol_v1(bigint,bigint,bigint,text,integer)', $q$_t2_murojaat_nomidan_v1$q$, null, 3, $q$m.beruvchi_kompaniya_id = p_kompaniya_id$q$,
      $q$p_kompaniya_id in (m.beruvchi_kompaniya_id, public._t2_murojaat_nomidan_v1(m))$q$),
    (34, 'public.t2_tomon_hujjat_ol_v1(bigint,bigint)', $q$_t2_murojaat_tomoni_v1$q$, null, 1, $q$      join public.t2_tomon_aloqa a on a.id = m.aloqa_id and a.holat = 'faol'
     where h.document_id = p_document_id
       and exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = p_actor_id and z.holat = 'faol' and z.kompaniya_id in (m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id))$q$,
      $q$     where h.document_id = p_document_id and public._t2_murojaat_aloqa_faol_v1(m)
       and exists (select 1 from public.t2_azolik z where z.foydalanuvchi_id = p_actor_id and z.holat = 'faol' and public._t2_murojaat_tomoni_v1(z.kompaniya_id, m))$q$),
    (35, 'public._t2_nazorat_vakil_korish(bigint,bigint,bigint,text)', $q$_t2_tomon_ruxsat_togri$q$, null, 1, $q$and p_resurs = any (v.resurslar))$q$,
      $q$and p_resurs = any (v.resurslar) and public._t2_vakolat_amalda_v1(v.id)
                    and exists (select 1 from public.t2_obyekt o where o.id = v.obyekt_id
                                 and (o.kompaniya_id = p_qabul_komp or public._t2_tomon_ruxsat_togri(p_qabul_komp, o.kompaniya_id, p_resurs, 'korish', o.id))))$q$),
    (36, 'public.t2_tomon_hujjat_ol_v1(bigint,bigint)', $q$_t2_vakil_hujjat_egasi_v1$q$, null, 1, $q$  if v_egasi is null then return jsonb_build_object('ok', false, 'code', 'DOCUMENT_FORBIDDEN'); end if;$q$,
      $q$  if v_egasi is null then v_egasi := public._t2_vakil_hujjat_egasi_v1(p_actor_id, p_document_id); end if;
  if v_egasi is null then return jsonb_build_object('ok', false, 'code', 'DOCUMENT_FORBIDDEN'); end if;$q$)
  ) as v(tartib, imzo, belgi, orniga, soni, eski, yangi) order by tartib loop
    d := pg_get_functiondef(x.imzo::regprocedure);
    continue when position(x.belgi in d) > 0;
    -- orniga: shu himoyani boshqa migratsiya o'z matni bilan qo'ygan (belgimiz yo'q, shuning uchun rollback ham unga tegmaydi).
    continue when position(x.orniga in d) > 0;
    n := (length(d) - length(replace(d, x.eski, ''))) / length(x.eski);
    if n <> x.soni then
      raise exception 'VAKIL-YOL: % drift (%) - kutilgan satr % marta, topildi %', x.imzo, x.belgi, x.soni, n;
    end if;
    execute replace(d, x.eski, x.yangi);
  end loop;
end $mig$;

revoke all on function public._t2_vakil_egasi_v1(bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_tomon_qabul_tomoni_v1(bigint,public.t2_tomon_taqdim) from public, anon, authenticated;
revoke all on function public._t2_vakil_taqdimlar_v1(bigint,boolean) from public, anon, authenticated;
revoke all on function public._t2_vakil_obyektlar_v1(bigint,bigint,jsonb) from public, anon, authenticated;
revoke all on function public._t2_murojaat_nomidan_v1(public.t2_tomon_murojaat) from public, anon, authenticated;
revoke all on function public._t2_murojaat_tomoni_v1(bigint,public.t2_tomon_murojaat) from public, anon, authenticated;
revoke all on function public._t2_murojaat_aloqa_faol_v1(public.t2_tomon_murojaat) from public, anon, authenticated;
revoke all on function public._t2_murojaat_menda_v1(bigint,public.t2_tomon_murojaat,text) from public, anon, authenticated;
revoke all on function public._t2_murojaat_vakil_idlar_v1(bigint,text,boolean) from public, anon, authenticated;
revoke all on function public._t2_tomon_hodisa_oluvchi_v1(bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_aosr_remark_rejim_v1(bigint,public.t2_tomon_taqdim) from public, anon, authenticated;
revoke all on function public._t2_vakil_hujjat_egasi_v1(bigint,bigint) from public, anon, authenticated;
grant execute on function public._t2_vakil_egasi_v1(bigint,bigint,bigint) to service_role;
grant execute on function public._t2_tomon_qabul_tomoni_v1(bigint,public.t2_tomon_taqdim) to service_role;
grant execute on function public._t2_vakil_taqdimlar_v1(bigint,boolean) to service_role;
grant execute on function public._t2_vakil_obyektlar_v1(bigint,bigint,jsonb) to service_role;
grant execute on function public._t2_murojaat_nomidan_v1(public.t2_tomon_murojaat) to service_role;
grant execute on function public._t2_murojaat_tomoni_v1(bigint,public.t2_tomon_murojaat) to service_role;
grant execute on function public._t2_murojaat_aloqa_faol_v1(public.t2_tomon_murojaat) to service_role;
grant execute on function public._t2_murojaat_menda_v1(bigint,public.t2_tomon_murojaat,text) to service_role;
grant execute on function public._t2_murojaat_vakil_idlar_v1(bigint,text,boolean) to service_role;
grant execute on function public._t2_tomon_hodisa_oluvchi_v1(bigint,bigint,bigint) to service_role;
grant execute on function public._t2_aosr_remark_rejim_v1(bigint,public.t2_tomon_taqdim) to service_role;
grant execute on function public._t2_vakil_hujjat_egasi_v1(bigint,bigint) to service_role;

notify pgrst, 'reload schema';
commit;
