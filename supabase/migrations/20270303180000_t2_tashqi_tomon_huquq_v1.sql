-- 20270303180000 - TASHQI TOMONLAR HUQUQI: buyurtmachi buxgalteri, davlat nazorati, bank/investor, yakka texnadzor.
-- Yangi ruxsat modeli YO'Q: mavjud aloqa (t2_tomon_aloqa) + ruxsat (t2_tomon_grant) + vakolat (t2_tomon_vakolat) ustida ishlaydi. Rol yadrosi o'zgarmaydi.
-- 1) To'lov xabari: buxgalter (financial.write) yozadi va bekor qiladi; texnik nazoratchi (inspektor) yozmaydi.
-- 2) Davlat nazorati F-2/AOSR ni qabul qilmaydi (tekshiradi va predpisaniya yozadi), vakolat faqat 'korish', pul raqamlari NULL.
-- 3) Bank, investor, sug'urta: faqat rahbar ochgan narsani ko'radi; fakt avto-ochilmaydi; qaror, tekshiruv, predpisaniya, to'lov xabari yo'q.
-- 4) Grafik jami summalari faqat smeta ('shartnoma_xulosa') yoki fakt alohida ochilgan bo'lsa qaytadi.
-- 2b) F-2/AOSR qarori - ruxsat ro'yxati: buyurtmachi, texnadzor, o'z subiga bosh pudratchi; AOSR da loyihachi va mualliflik nazorati ham. Mehmon va noma'lum rol - rad.
--     To'lov xabarini ham faqat ish beruvchi yozadi (subpudratchi, brigada, yetkazuvchi, tashuvchi, texnika ijarachisi emas).
-- 2c) F-2 ni yuborgan kompaniyada ham a'zo odam uni qabul qilmaydi (boshqa a'zo qabul qiladi, javobda ismi aytiladi); rad va tuzatish ochiq.
-- 4b) Vakolatni faqat OBYEKTNING buyurtmachisi (subpudratchi obyektida - bosh pudratchi) beradi; har o'qish va qarorda qayta tekshiriladi. Obyekt egasi o'z ishiga nazoratchi bo'lmaydi. Yopilgan aloqada texnik qaror yo'q.
-- 4c) Predpisaniya va tekshiruvni buyurtmachi va nazorat yozadi (laboratoriya, subpudratchi emas); qoralama tekshiruv faqat o'z obyektida davom etadi.
-- 4d) Akt-sverka va grafik summasi: a'zoning o'zida pul huquqi (narx.read / financial.read) bo'lmasa NULL.
-- 5) Kompaniyasiz texnadzor o'z shaxsiy ish joyi bilan taklifni STIRsiz qabul qiladi (boshqa rollarda STIR majburiy).
-- Pul formulasi o'zgarmaydi, jadval o'zgarmaydi. Usul: JONLI ta'rif ichida aniq satr almashtiriladi (precedent 20270227110000); satr soni mos kelmasa EXCEPTION (drift).
-- versiya: texnik (t2_qator o'qilmaydi)
begin;
set local lock_timeout = '3s';

do $chk$
declare f text;
begin
  foreach f in array array['public.t2_tomon_ruxsat_bor(bigint,bigint,text,text,bigint)',
    'public._t2_yonalish_munosabat_kalit_v1(text)',
    'public.t2_permission_allowed_v2(bigint,bigint,text)',
    'public.t2_zakazchik_sverka_v1(bigint,bigint,bigint,bigint)'] loop
    if to_regprocedure(f) is null then raise exception 'TASHQI-TOMON: % topilmadi', f; end if;
  end loop;
end $chk$;

-- Shu aloqada MENING rolim: t2_yonalish kaliti (erkin matn emas). Tomon emas / noma'lum -> NULL.
create or replace function public._t2_tomon_rolim_v1(p_kompaniya_id bigint, p_aloqa_id bigint)
returns text language sql stable security definer set search_path = public, pg_temp as $fn$
  select public._t2_yonalish_munosabat_kalit_v1(case when a.taklif_kompaniya_id = p_kompaniya_id then a.taklif_rol when a.qabul_kompaniya_id = p_kompaniya_id then a.qabul_rol end)
    from public.t2_tomon_aloqa a where a.id = p_aloqa_id
$fn$;

-- Bank, investor, sug'urta: faqat ko'radigan tomon (qaror, predpisaniya, tekshiruv, to'lov xabari yo'q).
create or replace function public._t2_tomon_moliyachi_mi_v1(p_kompaniya_id bigint, p_aloqa_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select coalesce(public._t2_tomon_rolim_v1(p_kompaniya_id, p_aloqa_id) in ('bank', 'investor', 'sugurta'), false)
$fn$;

-- Shu aloqada men ISH BERUVCHIMAN: buyurtmachi (davlat buyurtmachisi, direksiya ham) yoki o'z subpudratchisiga nisbatan bosh pudratchi. Ruxsat ro'yxati: noma'lum rol - yo'q.
create or replace function public._t2_tomon_ish_beruvchi_mi_v1(p_kompaniya_id bigint, p_aloqa_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select coalesce(z.men in ('buyurtmachi', 'buyurtmachi_davlat', 'direksiya') or (z.men = 'bosh_pudratchi' and z.u in ('subpudratchi', 'brigada')), false)
    from (select public._t2_tomon_rolim_v1(p_kompaniya_id, a.id) as men,
                 public._t2_tomon_rolim_v1(case when a.taklif_kompaniya_id = p_kompaniya_id then a.qabul_kompaniya_id else a.taklif_kompaniya_id end, a.id) as u
            from public.t2_tomon_aloqa a where a.id = p_aloqa_id) z
$fn$;

-- F-2/AOSR bo'yicha qaror chiqarmaydigan tomon. RUXSAT RO'YXATI: qarorni faqat ish beruvchi (yuqorida) va texnadzor, AOSR da yana loyihachi va mualliflik nazorati chiqaradi.
-- Qolgan hamma rol, havola bilan kirgan mehmon va noma'lum yoki yangi rol ham - rad: pudratchi aktni ularga yuborsa buyurtmachisiz "tasdiqlangan" bo'lib qolmasin.
create or replace function public._t2_tomon_akt_qarorsiz_mi_v1(p_kompaniya_id bigint, p_aloqa_id bigint, p_resurs text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select not (coalesce(public._t2_tomon_ish_beruvchi_mi_v1(p_kompaniya_id, p_aloqa_id), false)
      or coalesce(r = 'texnadzor' or (p_resurs = 'aosr' and r in ('loyihachi', 'mualliflik_nazorati')), false))
    from (select public._t2_tomon_rolim_v1(p_kompaniya_id, p_aloqa_id) as r) z
$fn$;

-- Obyekt aynan SHU aloqa orqali ochilganmi (obyekt, loyiha yoki shartnoma darajasidagi amaldagi ruxsat). Ikki kompaniyada bir nechta aloqa bo'lsa (bank va buyurtmachi) rol aralashmasin.
create or replace function public._t2_tomon_aloqa_obyekt_v1(p_aloqa_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select exists (select 1 from public.t2_tomon_grant g
      join public.t2_tomon_aloqa a on a.id = g.aloqa_id and a.holat = 'faol'
      join public.t2_obyekt o on o.id = p_obyekt_id and o.kompaniya_id = g.beruvchi_kompaniya_id
     where g.aloqa_id = p_aloqa_id and g.holat = 'faol' and g.oluvchi_kompaniya_id = p_kompaniya_id
       and (g.obyekt_id = o.id or (g.loyiha_id is not null and o.loyiha_id = g.loyiha_id)
            or (g.shartnoma_id is not null and exists (select 1 from public.t2_shartnoma_bog b where b.obyekt_id = o.id and b.shartnoma_id = g.shartnoma_id and b.holat = 'faol'))))
$fn$;

-- Obyekt menga ochilgan, lekin SHU aloqa orqali emas (boshqa aloqam orqali): bu aloqadagi rolim shu obyektga tegishli emas.
create or replace function public._t2_tomon_boshqa_aloqada_v1(p_aloqa_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select not public._t2_tomon_aloqa_obyekt_v1(p_aloqa_id, p_kompaniya_id, p_obyekt_id) and exists (select 1 from public.t2_obyekt o
      join public.t2_tomon_aloqa a on a.holat = 'faol' and ((a.taklif_kompaniya_id = p_kompaniya_id and a.qabul_kompaniya_id = o.kompaniya_id) or (a.qabul_kompaniya_id = p_kompaniya_id and a.taklif_kompaniya_id = o.kompaniya_id))
     where o.id = p_obyekt_id and a.id <> p_aloqa_id and public._t2_tomon_aloqa_obyekt_v1(a.id, p_kompaniya_id, o.id))
$fn$;

-- Shu kompaniya OBYEKTNING buyurtmachisimi: obyektni ochib bergan amaldagi aloqada mening rolim buyurtmachi (davlat buyurtmachisi, direksiya ham);
-- subpudratchi obyektida esa unga ish bergan bosh pudratchi. Kompaniya bo'yicha emas, obyekt bo'yicha: 101 da bank, 102 da buyurtmachi bo'lgan tomon 101 da buyurtmachi emas.
create or replace function public._t2_tomon_buyurtmachi_mi_v1(p_kompaniya_id bigint, p_obyekt_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select exists (select 1 from public.t2_obyekt o
      join public.t2_tomon_aloqa a on a.holat = 'faol' and ((a.taklif_kompaniya_id = p_kompaniya_id and a.qabul_kompaniya_id = o.kompaniya_id) or (a.qabul_kompaniya_id = p_kompaniya_id and a.taklif_kompaniya_id = o.kompaniya_id))
     where o.id = p_obyekt_id and o.kompaniya_id <> p_kompaniya_id and public._t2_tomon_aloqa_obyekt_v1(a.id, p_kompaniya_id, o.id)
      and public._t2_tomon_ish_beruvchi_mi_v1(p_kompaniya_id, a.id))
$fn$;

-- Vakolat haqiqatan amaldami: o'zi va aloqasi faol, bergan tomon obyekt egasining buyurtmachisi, vakil esa obyekt egasining o'zi emas.
-- Har o'qish va qarorda tekshiriladi: buyurtmachi bo'lmagan tomon (bank, investor, subpudratchi) bergan yoki keyin asosi yo'qolgan vakolat hech narsa ochmaydi.
create or replace function public._t2_vakolat_amalda_v1(p_vakolat_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select exists (select 1 from public.t2_tomon_vakolat v
      join public.t2_tomon_aloqa a on a.id = v.aloqa_id and a.holat = 'faol'
      join public.t2_obyekt o on o.id = v.obyekt_id
     where v.id = p_vakolat_id and v.holat = 'faol' and v.vakil_kompaniya_id <> o.kompaniya_id
       and public._t2_tomon_buyurtmachi_mi_v1(v.beruvchi_kompaniya_id, o.id))
$fn$;

-- Kim predpisaniya va tekshiruv yozadi: buyurtmachi, texnik/davlat/mualliflik nazorati, loyihachi; bosh pudratchi - faqat o'zi ish bergan tomonga.
-- Laboratoriya, subpudratchi, yetkazuvchi, bank yozmaydi (savol va boshqa murojaat hammaga ochiq).
create or replace function public._t2_tomon_predpisaniya_mi_v1(p_kompaniya_id bigint, p_aloqa_id bigint, p_obyekt_id bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select coalesce(z.men in ('buyurtmachi', 'buyurtmachi_davlat', 'direksiya', 'texnadzor', 'inspeksiya', 'mualliflik_nazorati', 'loyihachi')
      or (z.men = 'bosh_pudratchi' and z.u in ('subpudratchi', 'brigada', 'yetkazuvchi', 'texnika_ijarachi', 'tashuvchi', 'laboratoriya')), false)
     and not (p_obyekt_id is not null and public._t2_tomon_boshqa_aloqada_v1(p_aloqa_id, p_kompaniya_id, p_obyekt_id))
    from (select public._t2_tomon_rolim_v1(p_kompaniya_id, a.id) as men,
                 public._t2_tomon_rolim_v1(case when a.taklif_kompaniya_id = p_kompaniya_id then a.qabul_kompaniya_id else a.taklif_kompaniya_id end, a.id) as u
            from public.t2_tomon_aloqa a where a.id = p_aloqa_id) z
$fn$;

-- Davlat nazorati: obyekt egasi bilan (bevosita yoki buyurtmachi vakolati orqali) FAQAT 'inspeksiya' sifatida bog'langan bo'lsa pul ko'rmaydi.
create or replace function public._t2_tomon_pulsiz_mi_v1(p_koruvchi bigint, p_egasi bigint)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  with y as (
    select public._t2_tomon_rolim_v1(p_koruvchi, a.id) as k from public.t2_tomon_aloqa a
     where a.holat = 'faol' and ((a.taklif_kompaniya_id = p_koruvchi and a.qabul_kompaniya_id = p_egasi) or (a.qabul_kompaniya_id = p_koruvchi and a.taklif_kompaniya_id = p_egasi))
    union all
    select public._t2_tomon_rolim_v1(p_koruvchi, v.aloqa_id) from public.t2_tomon_vakolat v
      join public.t2_tomon_aloqa va on va.id = v.aloqa_id and va.holat = 'faol'
      join public.t2_obyekt o on o.id = v.obyekt_id and o.kompaniya_id = p_egasi
     where v.holat = 'faol' and v.vakil_kompaniya_id = p_koruvchi and public._t2_vakolat_amalda_v1(v.id)
  )
  -- 'mehmon' va roli noma'lum eski aloqa pul huquqi bermaydi: hisobga olinmaydi.
  select p_koruvchi is distinct from p_egasi and coalesce(bool_and(y.k = 'inspeksiya'), false) from y where y.k is not null and y.k <> 'mehmon'
$fn$;

-- To'lov xabarini kim yozadi/bekor qiladi: moliyani yuritadigan a'zo (financial.write - buxgalter) yoki qaror roli.
-- Texnik nazoratchi (quality.decide bor, financial.read yo'q) pul xabarini yozmaydi.
create or replace function public._t2_tomon_tolov_azo_v1(p_actor_id bigint, p_kompaniya_id bigint)
returns text language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare v_rol text;
begin
  v_rol := public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.write') then return v_rol; end if;
  if public._t2_tomon_rol_ok(v_rol, 'qaror') and (public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'financial.read')
     or not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide')) then return v_rol; end if;
  raise exception 'TOMON_ROL_YETARLI_EMAS: % roli "tolov_xabar" amalini bajara olmaydi', v_rol using errcode = '42501';
end $fn$;

-- Rad javobi: bu odam F-2 ni yuborgan kompaniyada ham a'zo. Kim qabul qila olishini aytadi: shu kompaniyaning qaror huquqi bor, yuborgan tomonda a'zo bo'lmagan a'zolari.
create or replace function public._t2_tomon_oz_f2_rad_v1(p_kompaniya_id bigint, p_yuboruvchi bigint)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $fn$
  select jsonb_build_object('ok', false, 'code', 'OZ_F2_QABUL', 'kim_qabul_qiladi', to_jsonb(x.kim), 'error',
      'Siz bu F-2 ni yuborgan kompaniyada ham a''zosiz, shuning uchun uni o''zingiz qabul qila olmaysiz. '
      || case when cardinality(x.kim) = 0 then 'Hozir boshqa qabul qila oladigan a''zo yo''q: kompaniyangizga rahbar yoki nazoratchi qo''shing'
              else 'Qabul qila oladi: ' || array_to_string(x.kim[1:5], ', ') || case when cardinality(x.kim) > 5 then ' va yana ' || (cardinality(x.kim) - 5) || ' kishi' else '' end end)
    from (select coalesce(array_agg(coalesce(nullif(btrim(f.ism), ''), 'ismi yozilmagan a''zo') order by f.ism, f.id), '{}'::text[]) as kim
            from public.t2_azolik z join public.t2_foydalanuvchi f on f.id = z.foydalanuvchi_id and f.holat = 'faol'
           where z.kompaniya_id = p_kompaniya_id and z.holat = 'faol' and public._t2_tomon_rol_ok(z.rol, 'qaror')
             and not exists (select 1 from public.t2_azolik y where y.kompaniya_id = p_yuboruvchi and y.foydalanuvchi_id = z.foydalanuvchi_id and y.holat = 'faol')) x
$fn$;

-- Kompaniyasiz texnadzor: o'z shaxsiy ish joyi bilan taklifni qabul qiladi (STIR shart emas). Boshqa rollarda STIR majburiy qoladi.
create or replace function public._t2_yakka_texnadzor_mi_v1(p_actor_id bigint, p_kompaniya_id bigint, p_rol text)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select coalesce(public._t2_yonalish_munosabat_kalit_v1(p_rol) = 'texnadzor'
    and exists (select 1 from public.t2_kompaniya k where k.id = p_kompaniya_id and k.shaxsiy_egasi_id = p_actor_id), false)
$fn$;

do $mig$
declare d text; x record; n integer;
begin
  for x in select * from (values
    (1, 'public.t2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)', $q$_t2_tomon_tolov_azo_v1$q$, null, 1, $q$perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'qaror');$q$,
      $q$perform public._t2_tomon_tolov_azo_v1(p_actor_id, p_kompaniya_id);$q$),
    (2, 'public.t2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)', $q$_t2_tomon_ish_beruvchi_mi_v1$q$, null, 1, $q$where a.holat = 'faol' and ((a.taklif_kompaniya_id = p_kompaniya_id and a.qabul_kompaniya_id = o.kompaniya_id)$q$,
      $q$where a.holat = 'faol' and public._t2_tomon_ish_beruvchi_mi_v1(p_kompaniya_id, a.id) and not public._t2_tomon_boshqa_aloqada_v1(a.id, p_kompaniya_id, o.id)
     and ((a.taklif_kompaniya_id = p_kompaniya_id and a.qabul_kompaniya_id = o.kompaniya_id)$q$),
    (3, 'public.t2_zakazchik_tolov_bekor_v1(bigint,bigint,bigint)', $q$_t2_tomon_tolov_azo_v1$q$, null, 1, $q$perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'qaror');$q$,
      $q$perform public._t2_tomon_tolov_azo_v1(p_actor_id, p_kompaniya_id);$q$),
    (4, 'public.t2_tomon_qaror_v1(bigint,bigint,bigint,text,text)', $q$TOMON_QAROR_EMAS$q$, null, 1, $q$    if v_rol in ('texnadzor', 'inspeksiya') then v_tur := 'mustaqil';$q$,
      $q$    if p_qaror is distinct from 'korilmoqda' and q.resurs in ('f2', 'aosr')
       and public._t2_tomon_akt_qarorsiz_mi_v1(p_kompaniya_id, a.id, q.resurs) then
      return jsonb_build_object('ok', false, 'code', 'TOMON_QAROR_EMAS', 'error', 'Bu tomon aktni qabul qilmaydi yoki rad etmaydi: qarorni buyurtmachi va texnik nazorat chiqaradi');
    end if;
    if v_rol in ('texnadzor', 'inspeksiya') then v_tur := 'mustaqil';$q$),
    (5, 'public.t2_tomon_qaror_v1(bigint,bigint,bigint,text,text)', $q$public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id)$q$, null, 1, $q$where v.holat = 'faol' and v.vakil_kompaniya_id = p_kompaniya_id and v.beruvchi_kompaniya_id = q.qabul_qiluvchi_kompaniya_id and v.obyekt_id = q.obyekt_id and q.resurs = any (v.resurslar)) then$q$,
      $q$where v.holat = 'faol' and v.vakil_kompaniya_id = p_kompaniya_id and v.beruvchi_kompaniya_id = q.qabul_qiluvchi_kompaniya_id and v.obyekt_id = q.obyekt_id and q.resurs = any (v.resurslar)
                   and public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id) is distinct from 'inspeksiya' and public._t2_vakolat_amalda_v1(v.id)) then$q$),
    (6, 'public.t2_tomon_qaror_v1(bigint,bigint,bigint,text,text)', $q$_t2_tomon_oz_f2_rad_v1$q$, null, 1, $q$  -- texnik bosqich: buyurtmachining yakuniy qabuli oldidan$q$,
      $q$  if q.resurs = 'f2' and v_yangi = 'qabul' and exists (select 1 from public.t2_azolik z where z.kompaniya_id = q.taqdim_etuvchi_kompaniya_id and z.foydalanuvchi_id = p_actor_id and z.holat = 'faol') then
    return public._t2_tomon_oz_f2_rad_v1(p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id);
  end if;
  -- texnik bosqich: buyurtmachining yakuniy qabuli oldidan$q$),
    (7, 'public.t2_nazorat_qaror_v1(bigint,bigint,bigint,text,text)', $q$TOMON_QAROR_EMAS$q$, null, 1, $q$  if q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id then
    if not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide') then$q$,
      $q$  if q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and q.resurs in ('f2', 'aosr') and public._t2_tomon_akt_qarorsiz_mi_v1(p_kompaniya_id, q.aloqa_id, q.resurs) then
    return jsonb_build_object('ok', false, 'code', 'TOMON_QAROR_EMAS', 'error', 'Bu tomon akt bo''yicha qaror chiqarmaydi: texnik qarorni buyurtmachi tayinlagan nazorat yozadi');
  end if;
  if q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id then
    if not public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide') then$q$),
    (8, 'public.t2_nazorat_qaror_v1(bigint,bigint,bigint,text,text)', $q$public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id)$q$, null, 1, $q$and q.resurs = any (v.resurslar) and v.amallar && array['texnik_qaror', 'qaror'])$q$,
      $q$and q.resurs = any (v.resurslar) and v.amallar && array['texnik_qaror', 'qaror']
                   and public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id) is distinct from 'inspeksiya' and public._t2_vakolat_amalda_v1(v.id))$q$),
    (9, 'public.t2_tomon_qaror_v1(bigint,bigint,bigint,text,text)', $q$'qaror' = any (v.amallar) and public._t2_vakolat_amalda_v1(v.id)$q$, null, 1, $q$and v.obyekt_id = q.obyekt_id and q.resurs = any (v.resurslar) and 'qaror' = any (v.amallar)) then$q$,
      $q$and v.obyekt_id = q.obyekt_id and q.resurs = any (v.resurslar) and 'qaror' = any (v.amallar) and public._t2_vakolat_amalda_v1(v.id)
                      and public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id) is distinct from 'inspeksiya') then$q$),
    (10, 'public._t2_bitim_vakillar_v1(bigint)', $q$_t2_vakolat_amalda_v1$q$, null, 1, $q$     and v.obyekt_id = any (public._t2_bitim_obyektlar_v1(b.id))$q$,
      $q$     and v.obyekt_id = any (public._t2_bitim_obyektlar_v1(b.id)) and public._t2_vakolat_amalda_v1(v.id)$q$),
    (11, 'public._t2_bitim_nomzod_idlar_v1(bigint)', $q$_t2_vakolat_amalda_v1$q$, null, 1, $q$   where v.vakil_kompaniya_id = p_kompaniya_id and v.holat = 'faol'$q$,
      $q$   where v.vakil_kompaniya_id = p_kompaniya_id and v.holat = 'faol' and public._t2_vakolat_amalda_v1(v.id)$q$),
    (12, 'public.t2_nazorat_tayinlar_v1(bigint,bigint)', $q$_t2_vakolat_amalda_v1$q$, null, 1, $q$where x.vakil_kompaniya_id = p_kompaniya_id and x.holat = 'faol')$q$,
      $q$where x.vakil_kompaniya_id = p_kompaniya_id and x.holat = 'faol' and public._t2_vakolat_amalda_v1(x.id))$q$),
    (13, 'public.t2_tomon_tolov_royxat_v1(bigint,bigint,text,text,integer)', $q$/* tashqi_tomon_v1 */$q$, $q$_t2_tomon_pul_korinadi$q$, 1, $q$'summa', t.summa,$q$,
      $q$'summa', /* tashqi_tomon_v1 */ case when (select public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id)) then t.summa end,$q$),
    (14, 'public.t2_nazorat_qaror_v1(bigint,bigint,bigint,text,text)', $q$ALOQA_FAOL_EMAS$q$, null, 1, $q$  insert into public.t2_nazorat_qaror ($q$,
      $q$  if not exists (select 1 from public.t2_tomon_aloqa where id = q.aloqa_id and holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'ALOQA_FAOL_EMAS', 'error', 'Aloqa faol emas');
  end if;
  insert into public.t2_nazorat_qaror ($q$),
    (15, 'public.t2_tomon_ruxsat_bor(bigint,bigint,text,text,bigint)', $q$_t2_vakolat_amalda_v1$q$, null, 1, $q$case when p_amal = 'qaror' then 'korish' else p_amal end, p_obyekt_id))$q$,
      $q$case when p_amal = 'qaror' then 'korish' else p_amal end, p_obyekt_id)
              and public._t2_vakolat_amalda_v1(v.id))$q$),
    (16, 'public._t2_nazorat_texnik_kerak(bigint,bigint)', $q$_t2_vakolat_amalda_v1$q$, null, 1, $q$and 'texnik_qaror' = any (v.amallar) and not ('qaror' = any (v.amallar)))$q$,
      $q$and 'texnik_qaror' = any (v.amallar) and not ('qaror' = any (v.amallar)) and public._t2_vakolat_amalda_v1(v.id))$q$),
    (17, 'public._t2_nazorat_taqdim_vakil_outbox()', $q$_t2_vakolat_amalda_v1$q$, null, 1, $q$and new.resurs = any (v.resurslar);$q$,
      $q$and new.resurs = any (v.resurslar) and public._t2_vakolat_amalda_v1(v.id);$q$),
    (18, 'public._t2_obyekt_ishtirokchi(bigint,bigint)', $q$_t2_vakolat_amalda_v1$q$, null, 1, $q$and v.vakil_kompaniya_id = p_kompaniya_id and v.obyekt_id = o.id)$q$,
      $q$and v.vakil_kompaniya_id = p_kompaniya_id and v.obyekt_id = o.id and public._t2_vakolat_amalda_v1(v.id))$q$),
    (19, 'public._t2_tomon_navbat_v1(bigint,bigint,bigint)', $q$_t2_vakolat_amalda_v1$q$, null, 1, $q$         order by (v.vakil_kompaniya_id = p_kompaniya_id) desc, v.id limit 1;$q$,
      $q$           and public._t2_vakolat_amalda_v1(v.id)
         order by (v.vakil_kompaniya_id = p_kompaniya_id) desc, v.id limit 1;$q$),
    (20, 'public.t2_tomon_vakolat_ber_v1(bigint,bigint,bigint,bigint,text[],text[],uuid)', $q$BUYURTMACHI_EMAS$q$, null, 1, $q$  if v_ega is null or v_ega = p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'OBYEKT_NOTOGRI'); end if;$q$,
      $q$  if v_ega is null or v_ega = p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'OBYEKT_NOTOGRI'); end if;
  if not public._t2_tomon_buyurtmachi_mi_v1(p_kompaniya_id, p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'BUYURTMACHI_EMAS', 'error', 'Nazoratchini faqat obyektning buyurtmachisi tayinlaydi');
  end if;
  if v_vakil = v_ega then
    return jsonb_build_object('ok', false, 'code', 'VAKIL_OBYEKT_EGASI', 'error', 'Obyektni qurayotgan kompaniya o''z ishiga nazoratchi bo''la olmaydi');
  end if;$q$),
    (21, 'public._t2_tomon_doira_qollash(bigint,bigint,jsonb,bigint)', $q$_t2_tomon_buyurtmachi_mi_v1$q$, null, 1, $q$if v_res is not null and v_ega <> v_oluvchi then$q$,
      $q$if v_res is not null and v_ega <> v_oluvchi and public._t2_tomon_buyurtmachi_mi_v1(p_beruvchi, v_ob) then$q$),
    (22, 'public.t2_nazorat_tayinlash_v1(bigint,bigint,bigint,bigint,uuid)', $q$t2_tomon_ruxsat_bor($q$, null, 1, $q$not public._t2_tomon_ruxsat_togri(p_kompaniya_id, v_ega, 'obyekt_holat', 'korish', p_obyekt_id)$q$,
      $q$not public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_ega, 'obyekt_holat', 'korish', p_obyekt_id)$q$),
    (23, 'public._t2_tomon_navbat_v1(bigint,bigint,bigint)', $q$_t2_tomon_akt_qarorsiz_mi_v1$q$, null, 1, $q$v_mening := v_qaror and (v_tomon = 'qabul' or ($q$,
      $q$v_mening := v_qaror and ((v_tomon = 'qabul' and not (q.resurs in ('f2', 'aosr') and public._t2_tomon_akt_qarorsiz_mi_v1(p_kompaniya_id, q.aloqa_id, q.resurs))) or ($q$),
    (24, 'public._t2_tomon_navbat_v1(bigint,bigint,bigint)', $q$'qaror' = any (v.amallar) and public._t2_vakolat_amalda_v1(v.id)$q$, null, 1, $q$             and q.resurs = any (v.resurslar) and 'qaror' = any (v.amallar))));$q$,
      $q$             and q.resurs = any (v.resurslar) and 'qaror' = any (v.amallar) and public._t2_vakolat_amalda_v1(v.id) and public._t2_tomon_rolim_v1(p_kompaniya_id, v.aloqa_id) is distinct from 'inspeksiya')));$q$),
    (25, 'public.t2_nazorat_tayinlar_v1(bigint,bigint)', $q$kv.id = x.vakil_kompaniya_id where x.holat = 'faol' and public._t2_vakolat_amalda_v1(x.id)$q$, null, 1, $q$kv.id = x.vakil_kompaniya_id where x.holat = 'faol')$q$,
      $q$kv.id = x.vakil_kompaniya_id where x.holat = 'faol' and public._t2_vakolat_amalda_v1(x.id))$q$),
    (26, 'public.t2_tomon_vakolat_ber_v1(bigint,bigint,bigint,bigint,text[],text[],uuid)', $q$INSPEKSIYA_FAQAT_KORISH$q$, null, 1, $q$  select kompaniya_id into v_ega from public.t2_obyekt where id = p_obyekt_id;$q$,
      $q$  if public._t2_tomon_rolim_v1(v_vakil, a.id) = 'inspeksiya' and p_amallar && array['texnik_qaror', 'qaror'] then
    return jsonb_build_object('ok', false, 'code', 'INSPEKSIYA_FAQAT_KORISH', 'error', 'Davlat nazoratiga faqat ko''rish beriladi: akt bo''yicha qaror vakolati berilmaydi');
  end if;
  select kompaniya_id into v_ega from public.t2_obyekt where id = p_obyekt_id;$q$),
    (27, 'public._t2_tomon_doira_qollash(bigint,bigint,jsonb,bigint)', $q$public._t2_tomon_rolim_v1(v_oluvchi, a.id)$q$, null, 1, $q$values (p_beruvchi, v_oluvchi, a.id, v_ob, v_res, array['korish', 'texnik_qaror'], p_actor_id)$q$,
      $q$values (p_beruvchi, v_oluvchi, a.id, v_ob, v_res, case when public._t2_tomon_rolim_v1(v_oluvchi, a.id) = 'inspeksiya' then array['korish'] else array['korish', 'texnik_qaror'] end, p_actor_id)$q$),
    (28, 'public._t2_tomon_doira_qollash(bigint,bigint,jsonb,bigint)', $q$'fakt', 'lab_natija']$q$, null, 1, $q$unnest(array['obyekt_holat', 'f2', 'aosr', 'hujjat', 'fakt']) x$q$,
      $q$unnest(array['obyekt_holat', 'f2', 'aosr', 'hujjat', 'fakt', 'lab_natija']) x$q$),
    (29, 'public.t2_zakazchik_bugun_v1(bigint,bigint)', $q$_t2_tomon_pulsiz_mi_v1$q$, null, 1, $q$if public._t2_tomon_sub_mi(p_kompaniya_id, v_egasi) then$q$,
      $q$if public._t2_tomon_sub_mi(p_kompaniya_id, v_egasi) or public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, v_egasi) then$q$),
    (30, 'public.t2_zakazchik_obyektlar_v2(bigint,bigint,bigint,boolean)', $q$_t2_tomon_pulsiz_mi_v1$q$, null, 1, $q$if public._t2_tomon_sub_mi(p_kompaniya_id, v_egasi) then$q$,
      $q$if public._t2_tomon_sub_mi(p_kompaniya_id, v_egasi) or public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, v_egasi) then$q$),
    (31, 'public.t2_tomon_taqdim_tafsilot_v1(bigint,bigint,bigint)', $q$_t2_tomon_pulsiz_mi_v1$q$, null, 1, $q$if public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id) then v_u :=$q$,
      $q$if public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id) and q.qabul_qiluvchi_kompaniya_id = p_kompaniya_id
     and not public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id) then v_u :=$q$),
    (32, 'public.t2_zakazchik_sverka_v1(bigint,bigint,bigint,bigint)', $q$_t2_tomon_pulsiz_mi_v1$q$, null, 1, $q$  if v_eg is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi yoki sizga ochilmagan'); end if;$q$,
      $q$  if v_eg is null or public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, v_eg) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Obyekt topilmadi yoki sizga ochilmagan'); end if;$q$),
    (33, 'public.t2_zakazchik_sverka_v1(bigint,bigint,bigint,bigint)', $q$'pul_korinadi', public._t2_tomon_pul_korinadi$q$, null, 1, $q$  return jsonb_build_object('ok', true, 'aktlar', v_akt,$q$,
      $q$  -- A'zoning o'zida pul huquqi bo'lmasa: hujjat raqami va sanasi qoladi, summa NULL (0 emas).
  if not public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id) then
    select jsonb_agg(e || jsonb_build_object('qqs_bilan', null) order by n) into v_akt from jsonb_array_elements(v_akt) with ordinality z(e, n);
    select jsonb_agg(e || jsonb_build_object('summa', null) order by n) into v_tl from jsonb_array_elements(v_tl) with ordinality z(e, n);
    select jsonb_agg(e || jsonb_build_object('summa', null) order by n) into v_f3 from jsonb_array_elements(v_f3) with ordinality z(e, n);
    v_akt := case when cardinality(v_f2) > 0 then coalesce(v_akt, '[]'::jsonb) end;
    v_tl := case when cardinality(v_tol) > 0 then coalesce(v_tl, '[]'::jsonb) end; v_f3 := case when cardinality(v_tol) > 0 then coalesce(v_f3, '[]'::jsonb) end;
  end if;
  return jsonb_build_object('pul_korinadi', public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id)) || jsonb_build_object('ok', true, 'aktlar', v_akt,$q$),
    (34, 'public.t2_tomon_grafik_v1(bigint,bigint,bigint,bigint)', $q$_t2_tomon_pulsiz_mi_v1$q$, null, 1, $q$case when not v_sub and jsonb_typeof(v->k) = 'object' then$q$,
      $q$case when not v_sub and not public._t2_tomon_pulsiz_mi_v1(p_kompaniya_id, p_beruvchi_kompaniya_id)
             and public.t2_tomon_ruxsat_bor(p_kompaniya_id, p_beruvchi_kompaniya_id, case k when 'paket_smeta' then 'shartnoma_xulosa' else 'fakt' end, 'korish', p_obyekt_id)
             and public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id)
             and jsonb_typeof(v->k) = 'object' then$q$),
    (35, 'public.t2_tomon_grafik_v1(bigint,bigint,bigint,bigint)', $q$(p_kompaniya_id, p_beruvchi_kompaniya_id) and public._t2_tomon_pul_korinadi($q$, null, 1, $q$not public._t2_tomon_mijoz_mi(p_kompaniya_id, p_beruvchi_kompaniya_id) then return v; end if;$q$,
      $q$not public._t2_tomon_mijoz_mi(p_kompaniya_id, p_beruvchi_kompaniya_id) and public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id) then return v; end if;$q$),
    (36, 'public.t2_tomon_grafik_v1(bigint,bigint,bigint,bigint)', $q$if v_sub or not public._t2_tomon_pul_korinadi($q$, null, 1, $q$  if v_sub or not public.t2_tomon_ruxsat_bor($q$,
      $q$  if v_sub or not public._t2_tomon_pul_korinadi(p_actor_id, p_kompaniya_id) or not public.t2_tomon_ruxsat_bor($q$),
    (37, 'public.t2_tomon_grant_saqla_v1(bigint,bigint,bigint,jsonb)', $q$MOLIYACHI_FAQAT_KORISH$q$, null, 1, $q$    v_loyiha := nullif(e->>'loyiha_id', '')::bigint; v_obyekt :=$q$,
      $q$    if public._t2_tomon_moliyachi_mi_v1(v_qarshi, a.id) and not (v_amallar <@ array['korish', 'tafsilot']) then
      return jsonb_build_object('ok', false, 'code', 'MOLIYACHI_FAQAT_KORISH', 'error', 'Bank, investor va sug''urtaga faqat ko''rish ochiladi');
    end if;
    v_loyiha := nullif(e->>'loyiha_id', '')::bigint; v_obyekt :=$q$),
    (38, 'public.t2_tomon_grant_saqla_v1(bigint,bigint,bigint,jsonb)', $q$and not public._t2_tomon_moliyachi_mi_v1(v_qarshi, a.id)
       and exists$q$, null, 1, $q$    if r.kalit = 'obyekt_holat' and 'korish' = any (v_amallar)
       and exists$q$,
      $q$    if r.kalit = 'obyekt_holat' and 'korish' = any (v_amallar)
       and not public._t2_tomon_moliyachi_mi_v1(v_qarshi, a.id)
       and exists$q$),
    (39, 'public.t2_nazorat_tekshiruv_yoz_v1(bigint,bigint,uuid,bigint,bigint,bigint,date,text,text,jsonb,text,boolean,integer)', $q$_t2_tomon_predpisaniya_mi_v1$q$, null, 1, $q$    v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);$q$,
      $q$    if not public._t2_tomon_predpisaniya_mi_v1(p_kompaniya_id, a.id, p_obyekt_id) then
      return jsonb_build_object('ok', false, 'code', 'ROL_NOTOGRI', 'error', 'Tekshiruvni buyurtmachi yoki nazorat tomoni yozadi');
    end if;
    v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);$q$),
    (40, 'public.t2_nazorat_tekshiruv_yoz_v1(bigint,bigint,uuid,bigint,bigint,bigint,date,text,text,jsonb,text,boolean,integer)', $q$t.obyekt_id is distinct from p_obyekt_id$q$, null, 1, $q$  if t.holat = 'yakunlandi' then$q$,
      $q$  -- Qoralama faqat o'z obyekti va o'z aloqasida davom etadi (boshqa obyekt nomi bilan predpisaniya ketmasin).
  if t.obyekt_id is distinct from p_obyekt_id or (ob.kompaniya_id <> p_kompaniya_id and t.aloqa_id is distinct from p_aloqa_id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Tekshiruv bu obyektga tegishli emas');
  end if;
  if t.holat = 'yakunlandi' then$q$),
    (41, 'public.t2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)', $q$_t2_tomon_predpisaniya_mi_v1$q$, null, 1, $q$  v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);$q$,
      $q$  if p_turi in ('predpisaniya', 'remark') and public._t2_tomon_moliyachi_mi_v1(p_kompaniya_id, a.id) then
    return jsonb_build_object('ok', false, 'code', 'ROL_NOTOGRI', 'error', 'Bank va investor predpisaniya yoki remark yozmaydi');
  end if;
  if p_turi = 'predpisaniya' and not public._t2_tomon_predpisaniya_mi_v1(p_kompaniya_id, a.id, p_obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'ROL_NOTOGRI', 'error', 'Predpisaniyani buyurtmachi yoki nazorat tomoni yozadi. Savol yoki boshqa murojaat yozishingiz mumkin');
  end if;
  v_ij := public._t2_tomon_qarshi(a, p_kompaniya_id);$q$),
    (42, 'public.t2_kompaniya_taklif_qabul_v1(bigint,text,text,bigint,text,text,text,uuid)', $q$/* yakka_texnadzor_v1 */$q$, null, 1, $q$  v_inn := coalesce(v_inn, a.qabul_inn);
  if v_inn is null or v_inn !~ '^[0-9]{9}$' then$q$,
      $q$  v_inn := coalesce(v_inn, a.qabul_inn, case when v_rejim = 'mavjud' and public._t2_yakka_texnadzor_mi_v1(p_actor_id, p_mavjud_kompaniya_id, a.qabul_rol) /* yakka_texnadzor_v1 */
    then (select nullif(btrim(coalesce(k.inn, '')), '') from public.t2_kompaniya k where k.id = p_mavjud_kompaniya_id) end);
  if v_inn is null and v_rejim = 'mavjud' and public._t2_yakka_texnadzor_mi_v1(p_actor_id, p_mavjud_kompaniya_id, a.qabul_rol) then
    null;  -- shaxsiy ish joyida STIR bo'lmasligi mumkin: aloqa STIRsiz ulanadi (kod bilan qabul qilishdagidek)
  elsif v_inn is null or v_inn !~ '^[0-9]{9}$' then$q$)
  ) as v(tartib, imzo, belgi, orniga, soni, eski, yangi) order by tartib loop
    d := pg_get_functiondef(x.imzo::regprocedure);
    continue when position(x.belgi in d) > 0;
    -- orniga: shu himoyani boshqa migratsiya o'z matni bilan qo'ygan (belgimiz yo'q, shuning uchun rollback ham unga tegmaydi).
    continue when position(x.orniga in d) > 0;
    n := (length(d) - length(replace(d, x.eski, ''))) / length(x.eski);
    if n <> x.soni then
      raise exception 'TASHQI-TOMON: % drift (%) - kutilgan satr % marta, topildi %', x.imzo, x.belgi, x.soni, n;
    end if;
    execute replace(d, x.eski, x.yangi);
  end loop;
end $mig$;

revoke all on function public._t2_tomon_rolim_v1(bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_tomon_moliyachi_mi_v1(bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_tomon_ish_beruvchi_mi_v1(bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_tomon_akt_qarorsiz_mi_v1(bigint,bigint,text) from public, anon, authenticated;
revoke all on function public._t2_tomon_aloqa_obyekt_v1(bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_tomon_boshqa_aloqada_v1(bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_tomon_buyurtmachi_mi_v1(bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_vakolat_amalda_v1(bigint) from public, anon, authenticated;
revoke all on function public._t2_tomon_predpisaniya_mi_v1(bigint,bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_tomon_pulsiz_mi_v1(bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_tomon_tolov_azo_v1(bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_tomon_oz_f2_rad_v1(bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_yakka_texnadzor_mi_v1(bigint,bigint,text) from public, anon, authenticated;
grant execute on function public._t2_tomon_rolim_v1(bigint,bigint) to service_role;
grant execute on function public._t2_tomon_moliyachi_mi_v1(bigint,bigint) to service_role;
grant execute on function public._t2_tomon_ish_beruvchi_mi_v1(bigint,bigint) to service_role;
grant execute on function public._t2_tomon_akt_qarorsiz_mi_v1(bigint,bigint,text) to service_role;
grant execute on function public._t2_tomon_aloqa_obyekt_v1(bigint,bigint,bigint) to service_role;
grant execute on function public._t2_tomon_boshqa_aloqada_v1(bigint,bigint,bigint) to service_role;
grant execute on function public._t2_tomon_buyurtmachi_mi_v1(bigint,bigint) to service_role;
grant execute on function public._t2_vakolat_amalda_v1(bigint) to service_role;
grant execute on function public._t2_tomon_predpisaniya_mi_v1(bigint,bigint,bigint) to service_role;
grant execute on function public._t2_tomon_pulsiz_mi_v1(bigint,bigint) to service_role;
grant execute on function public._t2_tomon_tolov_azo_v1(bigint,bigint) to service_role;
grant execute on function public._t2_tomon_oz_f2_rad_v1(bigint,bigint) to service_role;
grant execute on function public._t2_yakka_texnadzor_mi_v1(bigint,bigint,text) to service_role;

notify pgrst, 'reload schema';
commit;
