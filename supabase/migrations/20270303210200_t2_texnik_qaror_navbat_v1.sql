-- 20270303210200 — BOSH MUHANDIS: TEXNIK QARORLAR NAVBATI v1. Asos: 20270303210000 (rol), docs/IDORA_TOMONI_YOLI.md.
--
-- NEGA: «Sizdan kutilmoqda» (t2_kutilmoqda_v1) bosh muhandisga F-2, hujjat zanjiri, kelgan taqdim va murojaatni beradi, lekin ichki nazorat so'rovi,
-- AOSR qoralamalari, o'zimiz bergan predpisaniyaning qayta tekshiruvi, chizmadan smeta taklifi va smeta o'zgarishi (zamena) unda yo'q; xat va topshiriq aralash.
-- NIMA QO'SHILADI: IKKINCHI NAVBAT EMAS — bitta FAQAT O'QISH funksiyasi: mavjud navbat (o'zgarmagan) + yetishmagan 5 manba, tur bo'yicha sanoq bilan.
--   * meniki=true — qarorni aynan shu odam chiqara oladi; meniki=false — kutib turgan, lekin boshqa odam hal qiladigan ish (`kim`).
--   * har manba o'z ruxsati bilan (f2.approve, quality.decide, document.write, smeta.read), obyekt doirasi _t2_obyekt_doira_ok; summa BERILMAYDI
--     (F-2 summasi mavjud t2_f2_portfel_summa_v1 dan, ekran so'raganda).
--   * har manba ko'pi bilan 100 qator; to'lib ketsa toliq=false (son «kamida» deb o'qiladi). Yangi jadval, indeks, trigger yo'q.
-- YAMALGAN FUNKSIYALAR (faqat bosh_muhandis uchun; boshqa rollarga ta'siri yo'q):
--   * _t2_suhbat_hujjat_karta_v1, t2_nashr_holat_v1: hujjat zanjiri qarori tugmasi (20270303210000 uni _t2_hujjat_azo da ruxsat bergan) endi suhbat
--     kartasida va QR sahifasida ham chiqadi.
--   * t2_akt_lifecycle_transition_v1, t2_akt_tasdiqlash_v1: bosh muhandis faqat o'ziga ochiq obyektning F-2 sini hal qiladi (boshqa rollar avvalgidek).
-- Prodga QO'LLANMAGAN (egasi tasdiqlaydi). Ma'lumot yozilmaydi.
begin;
set local lock_timeout = '3s';

do $do$ declare x text; begin
  foreach x in array array['t2_akt','t2_aosr','t2_nazorat_ichki_sorov','t2_tomon_murojaat','t2_tomon_taqdim','t2_chizma_toplam','t2_chizma_revizya','t2_chizma_taklif','t2_smeta_ozgarish','t2_smeta_ozgarish_qator','t2_ozgarish_reestr','t2_topshiriq'] loop
    if to_regclass('public.' || x) is null then raise exception 'KERAKLI_JADVAL_YOQ: %', x; end if;
  end loop;
  if not ('f2.approve' = any (public.t2_role_permissions_v2('bosh_muhandis'))) then raise exception 'AVVAL_20270303210000_KERAK'; end if;
end $do$;

-- ───────────── 1. Obyekt doirasi va hujjat zanjiri tugmasi (suhbat kartasi, QR sahifasi) ─────────────
create or replace function public._t2_f2_doira_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $f$
  select not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol' and a.rol = 'bosh_muhandis')
      or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id);
$f$;
revoke all on function public._t2_f2_doira_v1(bigint, bigint, bigint) from public, anon, authenticated;
do $mig$ declare x record; d text; begin
  for x in select * from (values
    ('public.t2_akt_lifecycle_transition_v1(bigint,bigint,text,bigint,integer,uuid,text)', '_t2_f2_doira_v1',
     $s$if not found then return jsonb_build_object('ok', false, 'code', 'AKT_NOT_FOUND'); end if;$s$,
     $s$if not found then return jsonb_build_object('ok', false, 'code', 'AKT_NOT_FOUND'); end if;
  if not public._t2_f2_doira_v1(p_kompaniya_id, p_actor_id, v_akt.obyekt_id) then return jsonb_build_object('ok', false, 'code', 'AKT_NOT_FOUND'); end if;$s$),
    ('public.t2_akt_tasdiqlash_v1(bigint,bigint,integer,uuid)', '_t2_f2_doira_v1',
     $s$perform public.t2_require_permission_v2(v_akt.kompaniya_id, p_actor_id, 'f2.approve');$s$,
     $s$perform public.t2_require_permission_v2(v_akt.kompaniya_id, p_actor_id, 'f2.approve');
  if not public._t2_f2_doira_v1(v_akt.kompaniya_id, p_actor_id, v_akt.obyekt_id) then return jsonb_build_object('ok', false, 'sabab', 'yoq', 'xabar', 'Hujjat topilmadi: ' || p_akt_id); end if;$s$),
    ('public._t2_suhbat_hujjat_karta_v1(bigint,text,bigint)', 'bosh_muhandis',
     $s$.holat = 'jarayonda' and v_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto',$s$,
     $s$.holat = 'jarayonda' and v_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'bosh_muhandis', 'pto',$s$),
    ('public.t2_nashr_holat_v1(text,bigint)', 'bosh_muhandis',
     $s$.holat = 'jarayonda' and v_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto',$s$,
     $s$.holat = 'jarayonda' and v_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'bosh_muhandis', 'pto',$s$)
  ) v(imzo, belgi, eski, yangi) loop
    if to_regprocedure(x.imzo) is null then raise exception 'KERAKLI_FUNKSIYA_YOQ: %', x.imzo; end if;
    d := pg_get_functiondef(x.imzo::regprocedure);
    continue when position(x.belgi in d) > 0;
    if length(d) - length(replace(d, x.eski, '')) <> length(x.eski) then raise exception 'KUTILMAGAN_TANA: %', x.imzo; end if;
    execute replace(d, x.eski, x.yangi);
  end loop;
end $mig$;

-- ───────────── 2. Texnik qarorlar navbati (faqat o'qish) ─────────────
create or replace function public.t2_texnik_qaror_navbat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_tur text default null, p_limit integer default 50, p_offset integer default 0)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v_lim integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_off integer := least(greatest(coalesce(p_offset, 0), 0), 2000);
  v_rol text; v_f2 boolean; v_sifat boolean; v_hujjat boolean; v_smeta boolean; v_murojaat boolean; v_taqdim boolean; v_super boolean; v_korp boolean; v_f2yoz boolean;
  v jsonb; v_q jsonb := '[]'::jsonb; v_tugadi boolean := false; v_n integer; v_sahifa integer; v_out jsonb;
begin
  v_f2 := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'f2.approve'), false);
  v_f2yoz := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'f2.prepare'), false); -- qoralamani yakunlash uni tekshiruvga yuborishdan boshlanadi
  v_sifat := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'quality.decide'), false);
  -- Texnik qaror huquqi yo'q odam (kassir, smetachi, geodezist, begona) bu navbatni ko'rmaydi.
  if not (v_f2 or v_sifat) then raise exception 'PERMISSION_DENIED: texnik qarorlar' using errcode = '42501'; end if;
  if p_tur is not null and p_tur not in ('f2', 'hujjat', 'aosr', 'chizma', 'savol', 'predpisaniya', 'zamena') then raise exception 'TUR_NOTOGRI' using errcode = '22023'; end if;
  v_hujjat := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.write'), false);
  v_smeta := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'smeta.read'), false);
  v_super := public.t2_platforma_superadmin(p_actor_id);
  if v_super then v_rol := 'superadmin';
  else select a.rol into v_rol from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol'; end if;
  v_murojaat := coalesce(public._t2_tomon_rol_ok(v_rol, 'murojaat'), false);
  v_taqdim := coalesce(public._t2_tomon_rol_ok(v_rol, 'taqdim'), false);
  v_korp := coalesce((select k.f2_tasdiq_rejimi from public.t2_kompaniya k where k.id = p_kompaniya_id), 'shaxsiy') = 'korporativ';

  -- Mavjud navbat: maxfiylik va obyekt doirasi o'sha yerda. Odatda bitta chaqiruv; 100 dan ko'p bo'lsa keyingi sahifa (ko'pi bilan 600 qator).
  for v_sahifa in 0..5 loop
    v := public.t2_kutilmoqda_v1(p_kompaniya_id, p_actor_id, 100, v_sahifa * 100, null);
    v_n := jsonb_array_length(v->'qatorlar');
    v_q := v_q || (v->'qatorlar');
    -- O'ram yashirgan qatorlar (100 - v_n) shu sahifaning jamisidan ayrilgan: haqiqiy qoldiq = jami - ko'ringan.
    v_tugadi := (v->>'jami')::integer - v_n <= v_sahifa * 100;
    exit when v_tugadi;
  end loop;

  with n as (
    select e->>'manba_jadval' as mj, (e->>'manba_id')::bigint as mid, (e->>'obyekt_id')::bigint as ob, e->>'obyekt_nom' as ob_nom, e->>'sarlavha' as sarlavha, e->>'kimdan' as kimdan,
           (e->>'muddat')::date as muddat, (e->>'yaratilgan')::timestamptz as vaqt, e->'amallar' as amallar, e->'navbat' as nb,
           coalesce((e->>'oqilmagan')::boolean, false) as oqilmagan, coalesce(e->'bildirishnoma_idlar', '[]'::jsonb) as bid
      from jsonb_array_elements(v_q) e
  ),
  u as (
    -- 1) F-2 tasdig'i (mavjud navbatdan). Korporativ rejimda PTO yubormagan yoki shu odam o'zi tekshirgan akt - uning qarori emas.
    select 'f2'::text as tur, n.mj, n.mid, n.ob, n.ob_nom, n.sarlavha, null::text as kimdan, n.muddat, n.vaqt,
           case when a.lifecycle_status = 'rejected' then false when coalesce(a.lifecycle_status, 'draft') = 'draft' then not v_korp and v_f2yoz when not v_korp then true
                else z.oxirgi is distinct from p_actor_id and z.yubor is distinct from p_actor_id end as meniki,
           case when a.lifecycle_status = 'rejected' then 'f2_qaytgan' when a.lifecycle_status = 'submitted' then 'f2_tekshirish' when a.lifecycle_status = 'checked' then 'f2_tasdiqlash'
                when v_korp or not v_f2yoz then 'f2_yuborilmagan' else 'f2_yakunlash' end as holat,
           case when a.lifecycle_status = 'rejected' or ((v_korp or not v_f2yoz) and coalesce(a.lifecycle_status, 'draft') = 'draft') then 'pto' else 'tasdiqlovchi' end as kim,
           1::bigint as soni, jsonb_build_object('akt_id', a.id, 'oy', a.oy) as meta, n.oqilmagan, n.bid
      from n join public.t2_akt a on a.id = n.mid and a.kompaniya_id = p_kompaniya_id
      left join lateral (select max(h.actor_id) filter (where h.id = h.m_yubor) as yubor, max(h.actor_id) filter (where h.id = h.m_tek and a.lifecycle_status = 'checked') as oxirgi
             from (select t.id, t.actor_id, max(t.id) filter (where t.to_status = 'submitted') over () as m_yubor, max(t.id) filter (where t.to_status = 'checked') over () as m_tek
                     from public.t2_akt_holat_tarix t where t.akt_id = a.id) h) z on v_korp
     where n.mj = 't2_akt'
    union all
    -- 2) Hujjat zanjiri: navbat bizda.
    select 'hujjat', n.mj, n.mid, n.ob, n.ob_nom, n.sarlavha, n.kimdan, n.muddat, n.vaqt, n.amallar ? 'tasdiqlash', 'zanjir', 'rahbar', 1, '{}'::jsonb, n.oqilmagan, n.bid
      from n where n.mj = 't2_hujjat_zanjir'
    union all
    -- 3) Tomonlardan kelgan yoki bizga tuzatishga qaytgan hujjat. Chizmaga javob: document.write yoki quality.decide (t2_chizma_qaror_v1), buyurtmachi zanjiridan tashqari.
    select case when t.resurs in ('f2', 'aosr', 'chizma') then t.resurs else 'hujjat' end, n.mj, n.mid, n.ob, n.ob_nom, n.sarlavha, n.kimdan, n.muddat, n.vaqt,
           coalesce((n.nb->>'mening_navbatim')::boolean, false) or c.ok,
           case when c.ok then 'chizma_korish' when n.nb->>'qadam' = 'tuzatish' then 'tuzatish' when n.nb->>'qadam' = 'texnik' then 'texnik' else 'qabul' end, 'rahbar', 1,
           jsonb_strip_nulls(jsonb_build_object('varaq', c.varaq, 'nomidan', n.nb->>'nomidan_nom')), n.oqilmagan, n.bid
      from n join public.t2_tomon_taqdim t on t.id = n.mid
      left join lateral (select p.marka || '-' || p.varaq || ' rev. ' || r.revizya as nom, p.marka || '-' || p.varaq as varaq,
                                (v_hujjat or v_sifat) and t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.holat in ('yuborilgan', 'ko_rilmoqda') and r.buyurtmachi_aloqa_id is distinct from t.aloqa_id as ok
                           from public.t2_chizma_revizya r join public.t2_chizma_toplam p on p.id = r.toplam_id
                          where t.resurs = 'chizma' and t.manba_jadval = 't2_chizma_revizya' and r.id = t.manba_id) c0 on true
      cross join lateral (select coalesce(c0.ok, false) as ok, c0.varaq) c
     where n.mj = 't2_tomon_taqdim'
    union all
    -- 4) Bizga yozilgan murojaat: predpisaniya alohida, qolgani savol (remark, so'rov, loyiha savoli).
    select case when m.turi = 'predpisaniya' then 'predpisaniya' else 'savol' end, n.mj, n.mid, n.ob, n.ob_nom, n.sarlavha, n.kimdan, n.muddat, n.vaqt, v_murojaat, 'javob', 'rahbar', 1,
           jsonb_build_object('muhimlik', m.muhimlik), n.oqilmagan, n.bid
      from n join public.t2_tomon_murojaat m on m.id = n.mid where n.mj = 't2_tomon_murojaat'
    union all
    -- 5) Ochiq savol (topshiriq, savol belgisi) - shu odamga yoki hech kimga biriktirilmagan. Oddiy topshiriqlar «boshqa ishlar» da qoladi.
    select 'savol', n.mj, n.mid, n.ob, n.ob_nom, n.sarlavha, n.kimdan, n.muddat, n.vaqt, true, 'savol', null, 1, '{}'::jsonb, n.oqilmagan, n.bid
      from n join public.t2_topshiriq t on t.id = n.mid
     where n.mj = 't2_topshiriq' and t.savol and t.ijrochi_kompaniya_id = p_kompaniya_id and t.holat <> 'bajarildi' and coalesce(t.ijrochi_foydalanuvchi_id, p_actor_id) = p_actor_id
  ),
  q as (
    -- 6) Ichki nazorat so'rovi (F-2, AOSR va boshqa hujjat tashqariga ketishidan oldin): quality.decide.
    (select case when s.resurs in ('f2', 'aosr') then s.resurs else 'hujjat' end as tur, 't2_nazorat_ichki_sorov'::text as mj, s.id as mid, o.id as ob, o.nom as ob_nom,
            left(case s.resurs when 'f2' then 'F-2 ' || coalesce(nullif(btrim(a.raqam), ''), '#' || s.manba_id) when 'aosr' then 'АОСР ' || coalesce(nullif(btrim(g.raqam), ''), '#' || s.manba_id) || coalesce(': ' || nullif(btrim(g.ish_nomi), ''), '')
                 else s.resurs || ' #' || s.manba_id end, 200) as sarlavha, f.ism as kimdan, null::date as muddat, s.vaqt, true as meniki, 'ichki_nazorat'::text as holat, null::text as kim, 1::bigint as soni,
            jsonb_strip_nulls(jsonb_build_object('resurs', s.resurs, 'hujjat_id', s.manba_id, 'izoh', left(s.izoh, 300))) as meta
       from public.t2_nazorat_ichki_sorov s
       left join public.t2_akt a on s.resurs = 'f2' and a.id = s.manba_id and a.kompaniya_id = p_kompaniya_id
       left join public.t2_aosr g on s.resurs = 'aosr' and g.id = s.manba_id and g.kompaniya_id = p_kompaniya_id
       left join public.t2_obyekt o on o.id = coalesce(a.obyekt_id, g.obyekt_id)
       left join public.t2_foydalanuvchi f on f.id = s.actor_id
      where v_sifat and s.kompaniya_id = p_kompaniya_id and s.holat = 'ochiq' and (o.id is null or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id))
      order by s.id limit 100)
    union all
    -- 7) AOSR qoralamalari: obyekt bo'yicha BITTA karta. Belgi qoidasi mavjud _t2_aosr_qoralama_sabab_v1 (arzon belgilar oldindan elanadi; smeta sarlavhasidan tushgani AOSR sahifasida).
    (select 'aosr', 't2_aosr', g.obyekt_id, g.obyekt_id, o.nom, left(o.nom, 200), null, null::date, min(g.yaratildi), true, 'aosr_qoralama', null, count(*), '{}'::jsonb
       from public.t2_aosr g join public.t2_obyekt o on o.id = g.obyekt_id
      where v_taqdim and v_hujjat and g.kompaniya_id = p_kompaniya_id and g.holat = 'yangi' and g.qoralama_belgi is distinct from false
        and (g.qoralama_belgi or coalesce(g.izoh, '') ~* '^\s*avto\s*:' or coalesce(g.raqam, '') ~ '^(A|AU|S|OQ)-[0-9]{4,}$')
        and public._t2_aosr_qoralama_sabab_v1(g) is not null
      group by g.obyekt_id, o.nom having public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, g.obyekt_id) order by min(g.yaratildi) limit 100)
    union all
    -- 8) O'zimiz yozgan predpisaniya/murojaat: bajarildi deb qaytgan (tekshirib yopish) yoki qoralama (tasdiqlab yuborish).
    (select case when m.turi = 'predpisaniya' then 'predpisaniya' else 'savol' end, 't2_tomon_murojaat', m.id, m.obyekt_id, o.nom, left(m.sarlavha, 200), k.nom, m.muddat, coalesce(m.javob_vaqti, m.yaratildi), true,
            case when m.holat = 'bajarildi' then 'tekshir_yop' else 'qoralama_yubor' end, null, 1, jsonb_build_object('mendan', true, 'muhimlik', m.muhimlik)
       from public.t2_tomon_murojaat m join public.t2_kompaniya k on k.id = m.ijrochi_kompaniya_id left join public.t2_obyekt o on o.id = m.obyekt_id
      where v_murojaat and m.beruvchi_kompaniya_id = p_kompaniya_id and m.holat in ('bajarildi', 'qoralama')
        and (m.obyekt_id is null or o.kompaniya_id is distinct from p_kompaniya_id or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, m.obyekt_id))
      order by m.id limit 100)
    union all
    -- 9) Loyihachining chizmadagi smeta o'zgarish takliflari: revizya bo'yicha bitta karta (qaror t2_chizma_taklif_pto_v1, document.write).
    (select 'chizma', 't2_chizma_taklif', r.id, p.obyekt_id, o.nom, left(p.marka || '-' || p.varaq || ' rev. ' || r.revizya || coalesce(': ' || nullif(btrim(p.nom), ''), ''), 200), e.nom, null::date, min(l.yaratildi), true,
            'chizma_taklif', null, count(*), jsonb_build_object('varaq', p.marka || '-' || p.varaq)
       from (select distinct t.manba_id from public.t2_tomon_taqdim t join public.t2_tomon_aloqa a on a.id = t.aloqa_id and a.holat = 'faol'
              where t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id and t.resurs = 'chizma' and t.manba_jadval = 't2_chizma_revizya' and t.holat <> 'qaytarilgan') t
       join public.t2_chizma_revizya r on r.id = t.manba_id join public.t2_chizma_toplam p on p.id = r.toplam_id
       join public.t2_chizma_taklif l on l.revizya_id = r.id and l.holat = 'yangi'
       join public.t2_kompaniya e on e.id = p.kompaniya_id left join public.t2_obyekt o on o.id = p.obyekt_id
      where v_hujjat and (o.kompaniya_id is distinct from p_kompaniya_id or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p.obyekt_id))
      group by r.id, r.revizya, p.obyekt_id, o.nom, p.marka, p.varaq, p.nom, e.nom order by min(l.yaratildi) limit 100)
    union all
    -- 10) Smeta o'zgarishi (almashtirish, qo'shimcha, olib tashlash) tasdiq kutyapti. Kim tasdiqlashi t2_smeta_ozgarish_tasdiqlash_v1 qoidasi: bosh muhandis u ro'yxatda YO'Q (egasi qarori kerak).
    -- Faqat o'zgarish satri borlari: «qo'shimcha ish / zamena» tugmasi (t2_addrepl_execute_v1) yozuvi ham 'qoralama' bo'lib qoladi, lekin u smetaga allaqachon tushgan, tasdiqlanadigan narsasi yo'q.
    (select 'zamena', 't2_smeta_ozgarish', z.id, z.obyekt_id, o.nom, left(coalesce(nullif(btrim(z.raqam), ''), '#' || z.id) || coalesce(': ' || nullif(btrim(z.sabab), ''), ''), 200), null, null::date, z.yaratildi,
            coalesce(v_rol in ('boss', 'superadmin', 'rahbar') or (z.tur = 'olib_tashlash' and v_rol in ('admin', 'pto', 'prorab')), false), 'ozgarish_tasdiq', 'rahbar', 1,
            jsonb_build_object('ozgarish_tur', z.tur, 'qator_soni', z.qator_soni)
       from public.t2_obyekt o join public.t2_smeta_ozgarish z on z.obyekt_id = o.id and z.holat = 'qoralama'
      where v_smeta and o.kompaniya_id = p_kompaniya_id and exists (select 1 from public.t2_smeta_ozgarish_qator w where w.ozgarish_id = z.id)
        and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)
      order by z.id limit 100)
    union all
    -- 11) Zamenaning asosi bor, lekin tasdiqlangan deb belgilanmagan: obyekt bo'yicha bitta karta (yozish smeta.write).
    (select 'zamena', 't2_ozgarish_reestr', o.id, o.id, o.nom, left(o.nom, 200), null, null::date, min(r.yaratildi), false, 'zamena_asos', 'pto', count(*), '{}'::jsonb
       from public.t2_obyekt o join public.t2_ozgarish_reestr r on r.obyekt_id = o.id and r.holat in ('qoralama', 'kelishilgan')
      where v_smeta and o.kompaniya_id = p_kompaniya_id and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)
      group by o.id, o.nom order by min(r.yaratildi) limit 100)
  ),
  h as materialized (
    select u.* from u union all select q.*, false, '[]'::jsonb from q
  ),
  j as (
    select h.*, coalesce(h.muddat < current_date, false) as kechikkan,
           row_number() over (order by h.meniki desc, coalesce(h.muddat < current_date, false) desc, h.muddat nulls last, h.vaqt, h.mj, h.mid) as rn
      from h where p_tur is null or h.tur = p_tur
  )
  select jsonb_build_object('ok', true,
    'jami', (select count(*) from h where h.meniki),
    'kechikkan', (select count(*) from h where h.meniki and h.muddat < current_date),
    'kuzatuv', (select count(*) from h where not h.meniki),
    'boshqa', greatest(jsonb_array_length(v_q) - (select count(*) from u), 0),
    'toliq', v_tugadi and not exists (select 1 from n group by n.mj having count(*) >= 100) and not exists (select 1 from q group by q.mj having count(*) >= 100),
    'turlar', coalesce((select jsonb_agg(jsonb_build_object('tur', x.tur, 'soni', x.soni, 'kechikkan', x.kech, 'kuzatuv', x.kuz) order by x.tur)
        from (select h.tur, count(*) filter (where h.meniki) as soni, count(*) filter (where h.meniki and h.muddat < current_date) as kech, count(*) filter (where not h.meniki) as kuz from h group by h.tur) x), '[]'::jsonb),
    'tanlangan', (select count(*) from j),
    'qatorlar', coalesce((select jsonb_agg(jsonb_build_object('tur', j.tur, 'manba_jadval', j.mj, 'manba_id', j.mid, 'obyekt_id', j.ob, 'obyekt_nom', j.ob_nom, 'sarlavha', j.sarlavha, 'kimdan', j.kimdan,
        'muddat', j.muddat, 'yaratilgan', j.vaqt, 'kun', greatest(current_date - j.vaqt::date, 0), 'kechikkan', j.kechikkan, 'meniki', j.meniki, 'holat', j.holat, 'kim', case when not j.meniki then j.kim end,
        'soni', j.soni, 'meta', j.meta, 'bildirishnoma_idlar', j.bid) order by j.rn) from j where j.rn > v_off and j.rn <= v_off + v_lim), '[]'::jsonb))
    into v_out;
  return v_out;
end $$;
revoke all on function public.t2_texnik_qaror_navbat_v1(bigint, bigint, text, integer, integer) from public, anon, authenticated;
grant execute on function public.t2_texnik_qaror_navbat_v1(bigint, bigint, text, integer, integer) to service_role;
comment on function public.t2_texnik_qaror_navbat_v1(bigint, bigint, text, integer, integer)
  is 'versiya: texnik. Bosh muhandis navbati: t2_kutilmoqda_v1 + ichki nazorat, AOSR qoralama, predpisaniya nazorati, chizma taklifi, smeta o''zgarishi. Faqat o''qish, summasiz; f2.approve yoki quality.decide.';

commit;
