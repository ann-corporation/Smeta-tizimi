-- T2-AI-ISHCHI-HAQIQIY-001: AI ishchilar HAQIQIY ish qilsin (sabab: AI qadami faqat GitHub cron + KUZATUV_KALIT orqali ishlardi; sir yo'q -> 18 ish 'quruq' qoldi).
-- ADDITIV: yangi ishchi aosr_tekshiruvchi + F-2 tekshiruvchiga takror (qayta kelgan ish qatorlari) + natija holati rad + 30 kunlik avto-o'chirish + inbox'da token/model.
-- Mavjud funksiyalar to'liq qayta yoziladi (create or replace; faqat shu migratsiya patch qilgan joylar o'zgargan). BEGIN/COMMIT yo'q. Cron YOQILMAYDI, pul/hujjatga yozish YO'Q.
-- HAJM: +1 qator t2_ai_ishchi, <=2 qator t2_ai_sozlama (faqat hujjat_tekshiruvchi allaqachon yoqilgan kompaniyalarga; qo'lda). Natija qatorlari 30 kunda o'chadi.
-- RETENTION: qabul qilinmagan natija 30 kun, ish 45 kun (t2_ai_jadval_v1).
set local statement_timeout = '300s';

alter table public.t2_ai_natija drop constraint if exists t2_ai_natija_holat_check;
alter table public.t2_ai_natija add constraint t2_ai_natija_holat_check check (holat in ('yangi', 'oqildi', 'bajarildi', 'rad'));

insert into public.t2_ai_ishchi (kod, doira, nom, tavsif, kirish, vositalar, chiqish, model_daraja, sukut_jadval, ai_bor) values
  ('aosr_tekshiruvchi', 'kompaniya', 'AOSR yetishmovchiligi',
   'Fakt bajarilgan, lekin yashirin ishlar dalolatnomasi (AOSR) bog''lanmagan ish qatorlarini obyekt bo''yicha topadi va imzosiz AOSR larni ko''rsatadi. Faqat o''qiydi.',
   '{"obyekt_id":"ixtiyoriy"}'::jsonb, array['t2_aosr_coverage', 't2_aosr', 't2_aosr_fayl', 't2_obyekt'],
   '{"natija":"inbox","bandlar":["aosr_yetishmaydi"]}'::jsonb, 'fast', 'qolda', true)
on conflict (kod) do nothing;
update public.t2_ai_ishchi set tavsif = 'Yuborishdan oldin F2 qoralamasini tekshiradi: narxsiz qatorlar, smeta hajmidan oshgan, asosi yo''q, narx farqi, qayta kelgan (takror) ish qatorlari, podval mosligi. Bloklamaydi, faqat kamchiliklar ro''yxati.'
 where kod = 'hujjat_tekshiruvchi';

insert into public.t2_ai_sozlama (kompaniya_id, ishchi_kod, yoqilgan, jadval, soat, ai_xulosa, max_token_ish, kirish, actor_id)
select s.kompaniya_id, 'aosr_tekshiruvchi', true, 'qolda', 1, true, 3000, '{}'::jsonb, s.actor_id
  from public.t2_ai_sozlama s where s.ishchi_kod = 'hujjat_tekshiruvchi' and s.yoqilgan and s.kompaniya_id is not null
on conflict (coalesce(kompaniya_id, 0), ishchi_kod) do nothing;

create or replace function public._t2_ai_faktlar_v1(p_ishchi text, p_kompaniya bigint, p_bolak text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  v jsonb := '{}'::jsonb; v_a jsonb; v_b jsonb; v_c jsonb; v_id bigint; v_akt record; v_ob record;
  v_now bigint; v_old bigint; v_s7 integer; v_s14 integer;
begin
  if p_ishchi = 'kunlik_nazoratchi' then
    select jsonb_build_object('soni', count(*), 'royxat', coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'nom', left(x.nom, 80)) order by x.id) filter (where x.rn <= 10), '[]'::jsonb))
      into v_a
      from (select o.id, o.nom, row_number() over (order by o.id) as rn from public.t2_obyekt o
             where o.kompaniya_id = p_kompaniya and o.holat = 'faol' and o.tur = 'obyekt'
               and exists (select 1 from public.t2_qator q where q.obyekt_id = o.id and q.versiya_holat = 'faol')
               and not exists (select 1 from public.t2_akt a where a.obyekt_id = o.id and a.tur = 'fakt' and a.holat <> 'bekor'
                                and coalesce(a.sana, a.yaratildi::date) >= current_date - 7)) x;
    with u as (
      select 'xat'::text as tur, x.id, left(coalesce(x.mavzu, ''), 80) as sarlavha, x.javob_muddati as muddat
        from public.t2_xat x where x.qabul_kompaniya_id = p_kompaniya and x.holat <> 'javob_berildi' and x.javob_muddati is not null
      union all
      select 'murojaat', m.id, left(coalesce(m.sarlavha, ''), 80), m.muddat
        from public.t2_tomon_murojaat m where m.ijrochi_kompaniya_id = p_kompaniya and m.holat = 'ochiq'
      union all
      select 'zanjir', z.id, left(coalesce(z.sarlavha, ''), 80), s.muddat
        from public.t2_hujjat_zanjir_qadam s join public.t2_hujjat_zanjir z on z.id = s.zanjir_id
       where s.kompaniya_id = p_kompaniya and s.holat = 'navbat' and z.holat = 'jarayonda')
    select jsonb_build_object('xat', count(*) filter (where u.tur = 'xat'), 'murojaat', count(*) filter (where u.tur = 'murojaat'),
             'zanjir', count(*) filter (where u.tur = 'zanjir'),
             'otgan', count(*) filter (where u.muddat < current_date),
             'yaqin', count(*) filter (where u.muddat >= current_date and u.muddat <= current_date + 3),
             'royxat', (select coalesce(jsonb_agg(jsonb_build_object('tur', z2.tur, 'id', z2.id, 'sarlavha', z2.sarlavha, 'muddat', z2.muddat) order by z2.muddat nulls last, z2.id), '[]'::jsonb)
                          from (select * from u order by muddat nulls last, id limit 10) z2))
      into v_b from u;
    select jsonb_build_object('ochiq', count(*) filter (where i.holat = 'ochiq'),
             'yangi', count(*) filter (where i.holat = 'ochiq' and i.birinchi_at >= now() - interval '1 day'))
      into v_c from public.t2_solishtiruv_istisno i where i.kompaniya_id = p_kompaniya;
    return jsonb_build_object('bolak', '*', 'fakt_yoq', v_a, 'hujjat', v_b, 'solishtiruv', v_c);

  elsif p_ishchi = 'hujjat_tekshiruvchi' then
    v_id := nullif(p_bolak, '')::bigint;
    select a.id, a.obyekt_id, a.raqam into v_akt from public.t2_akt a
     where a.id = v_id and a.kompaniya_id = p_kompaniya and a.tur = 'f2' and a.holat = 'qoralama';
    if not found then return jsonb_build_object('bolak', p_bolak, 'xato', 'AKT_YOQ'); end if;
    with s as (
      select aq.id as aq_id, aq.qator_id, left(coalesce(q.nom, ''), 80) as nom, aq.hajm, aq.narx, aq.baseline_narx, aq.narx_manba, aq.provenance_status, q.hajm as smeta_hajm, q.kod as q_kod, q.nom_key as q_nk, q.birlik_key as q_bk, q.tur as q_tur,
             exists (select 1 from public.t2_akt_qator fq join public.t2_akt fa on fa.id = fq.akt_id
                      where fa.obyekt_id = v_akt.obyekt_id and fa.tur = 'fakt' and fa.holat <> 'bekor' and fq.qator_id = aq.qator_id) as fakt_bor
        from public.t2_akt_qator aq left join public.t2_qator q on q.id = aq.qator_id and q.versiya_holat = 'faol'
       where aq.akt_id = v_akt.id),
    k as (
      select 'narxsiz'::text as tur, aq_id, qator_id, nom from s where narx is null and coalesce(provenance_status, '') <> 'price_intentionally_absent'
      union all select 'asosiz', aq_id, qator_id, nom from s where narx_manba is null or narx_manba = 'qol_nomalum'
      union all select 'hajm_oshgan', aq_id, qator_id, nom from s where smeta_hajm is not null and hajm > smeta_hajm * 1.001 + 0.0005
      union all select 'narx_farq', aq_id, qator_id, nom from s where baseline_narx is not null and narx is not null and abs(narx - baseline_narx) > 0.005
      union all select 'faktsiz', aq_id, qator_id, nom from s where coalesce(hajm, 0) > 0 and not fakt_bor
      -- takror: ISH qatorlari (resurs/material/uskuna emas) bir xil kod+nom+birlik+hajm+narx bilan akt ichida qayta kelgan (2-chi va keyingilari)
      union all select 'takror', d.aq_id, d.qator_id, d.nom
        from (select s2.aq_id, s2.qator_id, s2.nom, row_number() over (partition by s2.q_kod, s2.q_nk, s2.q_bk, s2.hajm, s2.narx order by s2.aq_id) as rn
                from s s2 where s2.q_tur not in ('rs', 'mat', 'ob') and coalesce(s2.hajm, 0) > 0 and s2.q_nk is not null) d where d.rn > 1)
    select coalesce(jsonb_object_agg(g.tur, jsonb_build_object('soni', g.n, 'namuna', g.namuna)), '{}'::jsonb) into v_a from (
      select kk.tur, count(*) as n,
             (select coalesce(jsonb_agg(jsonb_build_object('qator_id', z.qator_id, 'nom', z.nom)), '[]'::jsonb)
                from (select z0.qator_id, z0.nom from k z0 where z0.tur = kk.tur order by z0.aq_id limit 5) z) as namuna
        from k kk group by kk.tur) g;
    select count(*) into v_s7 from public.t2_akt_qator aq where aq.akt_id = v_akt.id;
    select jsonb_build_object('yoq', not exists (select 1 from public.t2_akt_podval p where p.akt_id = v_akt.id),
             'farq', exists (select 1 from public.t2_akt_podval p where p.akt_id = v_akt.id and p.hujjat_itogo4 is not null and p.itogo4 is not null
                                and abs(p.hujjat_itogo4 - p.itogo4) > 1))
      into v_b;
    return jsonb_build_object('bolak', p_bolak, 'akt_id', v_akt.id, 'obyekt_id', v_akt.obyekt_id, 'raqam', left(coalesce(v_akt.raqam, ''), 40),
                              'qator_soni', v_s7, 'kamchilik', v_a, 'podval', v_b);

  elsif p_ishchi = 'narx_kuzatuvchi' then
    v_id := nullif(p_bolak, '')::bigint;
    select o.id, o.nom into v_ob from public.t2_obyekt o where o.id = v_id and o.kompaniya_id = p_kompaniya and o.holat = 'faol';
    if not found then return jsonb_build_object('bolak', p_bolak, 'xato', 'OBYEKT_YOQ'); end if;
    -- narxsiz (resurs qatorlari); nomzod: mavjud narx manbalari (t2_narx_taklif) — bir nechta yetkazuvchi bo'lsa ARIFMETIK O'RTACHA + manba soni
    with n as (
      select q.id, q.nom, q.birlik from public.t2_qator q
       where q.obyekt_id = v_ob.id and q.versiya_holat = 'faol' and q.tur in ('rs', 'mat', 'ob') and q.narx is null),
    t as (
      select tk.qator_id, count(distinct tk.manba_id) as manba_soni, avg(tk.manba_narx) as ortacha, string_agg(distinct coalesce(tk.nds_holati, 'nomalum'), ',') as nds
        from public.t2_narx_taklif tk where tk.obyekt_id = v_ob.id and tk.manba_narx is not null and tk.qator_id in (select id from n) group by tk.qator_id)
    select jsonb_build_object('soni', (select count(*) from n), 'taklifli', (select count(*) from t),
             'namuna', (select coalesce(jsonb_agg(jsonb_build_object('qator_id', z.id, 'nom', left(z.nom, 80), 'birlik', z.birlik, 'manba_soni', z.manba_soni,
                                      'ortacha', z.ortacha, 'nds', z.nds) order by z.manba_soni desc nulls last, z.id), '[]'::jsonb)
                          from (select n.id, n.nom, n.birlik, t.manba_soni, t.ortacha, t.nds from n left join t on t.qator_id = n.id
                                 order by (t.qator_id is null), t.manba_soni desc nulls last, n.id limit 15) z))
      into v_a;
    select jsonb_build_object('soni', count(*),
             'namuna', coalesce(jsonb_agg(jsonb_build_object('qator_id', z.qator_id, 'nom', left(z.nom, 80), 'hozirgi', z.hozirgi_narx, 'manba', z.manba_narx) order by z.ogish desc) filter (where z.rn <= 10), '[]'::jsonb))
      into v_b
      from (select h.qator_id, h.nom, h.hozirgi_narx, h.manba_narx, abs(h.manba_narx - h.hozirgi_narx) / h.hozirgi_narx as ogish,
                   row_number() over (order by abs(h.manba_narx - h.hozirgi_narx) / h.hozirgi_narx desc) as rn
              from public.t2_narx_dalil_holat h
             where h.obyekt_id = v_ob.id and h.hozirgi_narx is not null and h.hozirgi_narx <> 0 and h.manba_narx is not null
               and abs(h.manba_narx - h.hozirgi_narx) / h.hozirgi_narx > 0.10) z;
    return jsonb_build_object('bolak', p_bolak, 'obyekt_id', v_ob.id, 'obyekt_nom', left(coalesce(v_ob.nom, ''), 80), 'narxsiz', v_a, 'eskirgan', v_b);

  elsif p_ishchi = 'aosr_tekshiruvchi' then
    -- Yashirin ishlar (AOSR) yetishmovchiligi: fakt bajarilgan, lekin AOSR (bekor emas) bog'lanmagan yashirin ish qatorlari. Faqat hajm/nom; summa YO'Q.
    v_id := nullif(p_bolak, '')::bigint;
    select o.id, o.nom into v_ob from public.t2_obyekt o where o.id = v_id and o.kompaniya_id = p_kompaniya and o.holat = 'faol';
    if not found then return jsonb_build_object('bolak', p_bolak, 'xato', 'OBYEKT_YOQ'); end if;
    select jsonb_build_object('yashirin_soni', count(*) filter (where c.yashirin), 'aktsiz', count(*) filter (where c.yashirin and not c.akt_bor),
             'namuna', coalesce((select jsonb_agg(jsonb_build_object('qator_id', z.qator_id, 'nom', left(z.nom, 80), 'birlik', z.birlik, 'fakt_hajm', z.fakt_hajm) order by z.fakt_hajm desc nulls last, z.qator_id)
                                   from (select c2.qator_id, c2.nom, c2.birlik, c2.fakt_hajm from public.t2_aosr_coverage c2
                                          where c2.obyekt_id = v_ob.id and c2.yashirin and not c2.akt_bor order by c2.fakt_hajm desc nulls last, c2.qator_id limit 12) z), '[]'::jsonb))
      into v_a from public.t2_aosr_coverage c where c.obyekt_id = v_ob.id;
    select jsonb_build_object('soni', count(*), 'imzosiz', count(*) filter (where not exists (select 1 from public.t2_aosr_fayl f where f.aosr_id = a.id and f.imzolangan)))
      into v_b from public.t2_aosr a where a.obyekt_id = v_ob.id and a.kompaniya_id = p_kompaniya and a.holat <> 'bekor';
    return jsonb_build_object('bolak', p_bolak, 'obyekt_id', v_ob.id, 'obyekt_nom', left(coalesce(v_ob.nom, ''), 80), 'yashirin', v_a, 'aosr', v_b);

  elsif p_ishchi = 'tizim_sogligi' then
    select coalesce(jsonb_agg(jsonb_build_object('sahifa', z.sahifa, 'amal', z.amal, 'kod', z.kod, 'soni', z.n) order by z.n desc), '[]'::jsonb) into v_a
      from (select f.sahifa, f.amal, f.kod, sum(f.soni) as n from public.t2_friksiya f
             where f.kun >= current_date - 7 and f.hodisa = 'xato' group by f.sahifa, f.amal, f.kod order by sum(f.soni) desc limit 5) z;
    select count(*) filter (where created_at >= now() - interval '7 days'), count(*) filter (where created_at >= now() - interval '14 days' and created_at < now() - interval '7 days')
      into v_s7, v_s14 from public.t2_signal where state = 'open' or created_at >= now() - interval '14 days';
    v_b := jsonb_build_object('ochiq', (select count(*) from public.t2_signal where state = 'open'), 'yangi_7k', v_s7, 'avvalgi_7k', v_s14);
    select db_bytes into v_now from public.t2_baza_hajm_tarix order by olingan desc limit 1;
    select db_bytes into v_old from public.t2_baza_hajm_tarix where olingan <= now() - interval '6 days' order by olingan desc limit 1;
    v_c := jsonb_build_object('mb', round(coalesce(v_now, 0) / 1048576.0), 'mb_7k_oldin', case when v_old is null then null else round(v_old / 1048576.0) end, 'chegara_mb', 500);
    v := jsonb_build_object('bolak', '*', 'friksiya_xato', v_a, 'signal', v_b, 'hajm', v_c,
      'solishtiruv', (select jsonb_build_object('ochiq', count(*) filter (where holat = 'ochiq'), 'yangi_7k', count(*) filter (where holat = 'ochiq' and birinchi_at >= now() - interval '7 days'))
                        from public.t2_solishtiruv_istisno),
      'ai', (select jsonb_build_object('chaqiruv_7k', count(*), 'xato_7k', count(*) filter (where not muvaffaqiyat)) from public.t2_agent_sarf where vaqt >= now() - interval '7 days'),
      'ish', (select jsonb_build_object('xato_7k', count(*) filter (where holat = 'xato'), 'limit_7k', count(*) filter (where holat = 'limit')) from public.t2_ai_ish where yaratildi >= now() - interval '7 days'));
    begin
      -- sekin so'rovlar: faqat queryid + chaqiruv soni + o'rtacha ms (so'rov matni olinmaydi)
      execute 'select coalesce(jsonb_agg(jsonb_build_object(''id'', z.queryid::text, ''chaqiruv'', z.calls, ''ms'', round(z.mean_exec_time::numeric)) order by z.mean_exec_time desc), ''[]''::jsonb) '
        || 'from (select queryid, calls, mean_exec_time from extensions.pg_stat_statements where mean_exec_time > 1000 and calls >= 5 order by mean_exec_time * calls desc limit 5) z' into v_a;
    exception when others then v_a := '[]'::jsonb;
    end;
    return v || jsonb_build_object('sekin', coalesce(v_a, '[]'::jsonb));
  end if;
  return jsonb_build_object('bolak', p_bolak, 'xato', 'ISHCHI_NOMALUM');
end $$;
comment on function public._t2_ai_faktlar_v1(text, bigint, text) is 'versiya: versiya - t2_qator faqat faol (versiya_holat = ''faol'') qatorlar; F2/fakt tarixi t2_akt_qator orqali filtrsiz (B toifa). Faqat o''qiydi, summa qaytarmaydi.';

create or replace function public._t2_ai_bolaklar_v1(p_ishchi text, p_kompaniya bigint, p_kirish jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v jsonb := '[]'::jsonb; v_id text;
begin
  if p_ishchi in ('kunlik_nazoratchi', 'tizim_sogligi') then return jsonb_build_array('*'); end if;
  if p_ishchi = 'hujjat_tekshiruvchi' then
    v_id := nullif(p_kirish ->> 'akt_id', '');
    if v_id is not null then return jsonb_build_array(v_id); end if;
    select coalesce(jsonb_agg(z.id::text), '[]'::jsonb) into v from (
      select a.id from public.t2_akt a where a.kompaniya_id = p_kompaniya and a.tur = 'f2' and a.holat = 'qoralama'
       and (nullif(p_kirish ->> 'obyekt_id', '') is null or a.obyekt_id = (p_kirish ->> 'obyekt_id')::bigint)
       order by a.yangilandi desc, a.id desc limit 8) z;
    return v;
  end if;
  if p_ishchi = 'narx_kuzatuvchi' then
    v_id := nullif(p_kirish ->> 'obyekt_id', '');
    if v_id is not null then return jsonb_build_array(v_id); end if;
    select coalesce(jsonb_agg(z.obyekt_id::text), '[]'::jsonb) into v from (
      select q.obyekt_id, count(*) as n from public.t2_qator q join public.t2_obyekt o on o.id = q.obyekt_id
       where o.kompaniya_id = p_kompaniya and o.holat = 'faol' and q.versiya_holat = 'faol' and q.tur in ('rs', 'mat', 'ob') and q.narx is null
       group by q.obyekt_id order by n desc, q.obyekt_id limit 6) z;
    return v;
  end if;
  if p_ishchi = 'aosr_tekshiruvchi' then
    v_id := nullif(p_kirish ->> 'obyekt_id', '');
    if v_id is not null then return jsonb_build_array(v_id); end if;
    select coalesce(jsonb_agg(z.obyekt_id::text), '[]'::jsonb) into v from (
      select c.obyekt_id, count(*) as n from public.t2_aosr_coverage c join public.t2_obyekt o on o.id = c.obyekt_id
       where o.kompaniya_id = p_kompaniya and o.holat = 'faol' and c.yashirin and not c.akt_bor
       group by c.obyekt_id order by n desc, c.obyekt_id limit 6) z;
    return v;
  end if;
  if p_ishchi = 'internet_kuzatuvchi' then
    select coalesce(jsonb_agg(z.id::text), '[]'::jsonb) into v from (
      select k.id from public.t2_agent_kuzatuv_url k
       where k.faol and (k.oxirgi_vaqt is null or k.oxirgi_vaqt <= now() - make_interval(hours => k.chastota_soat)) order by k.oxirgi_vaqt nulls first, k.id limit 3) z;
    return v;
  end if;
  return v;
end $$;
comment on function public._t2_ai_bolaklar_v1(text, bigint, jsonb) is 'versiya: versiya - t2_qator faqat faol (versiya_holat = ''faol'') qatorlar; qadam bo''laklarini (akt/obyekt/manba id) tanlaydi, faqat o''qiydi.';

create or replace function public._t2_ai_quruq_v1(p_ishchi text, p_f jsonb) returns jsonb
language plpgsql immutable set search_path = public, pg_temp as $$
declare
  e jsonb; bands jsonb := '[]'::jsonb; v_max integer := 0; v_n integer; v_txt text; v_sar text; v_x jsonb; k text; v_m integer; v_old integer;
begin
  if p_ishchi = 'kunlik_nazoratchi' then
    e := p_f -> 0;
    v_n := coalesce((e #>> '{fakt_yoq,soni}')::integer, 0);
    if v_n > 0 then bands := bands || public._t2_ai_band_v1('fakt_yoq', 1, format('7 kun ichida fakt kiritilmagan obyektlar: %s ta', v_n), e #> '{fakt_yoq,royxat}'); v_max := greatest(v_max, 1); end if;
    v_n := coalesce((e #>> '{hujjat,otgan}')::integer, 0);
    if v_n > 0 then bands := bands || public._t2_ai_band_v1('muddat_otgan', 2, format('Muddati o''tgan hujjat/murojaat/qadam: %s ta', v_n), e #> '{hujjat,royxat}'); v_max := 2; end if;
    v_n := coalesce((e #>> '{hujjat,yaqin}')::integer, 0);
    if v_n > 0 then bands := bands || public._t2_ai_band_v1('muddat_yaqin', 1, format('Muddati 3 kun ichida tugaydigan: %s ta', v_n)); v_max := greatest(v_max, 1); end if;
    v_n := coalesce((e #>> '{hujjat,xat}')::integer, 0) + coalesce((e #>> '{hujjat,murojaat}')::integer, 0) + coalesce((e #>> '{hujjat,zanjir}')::integer, 0);
    if v_n > 0 then bands := bands || public._t2_ai_band_v1('javob_kutayotgan', 1,
        format('Javob kutayotgan: xat %s, murojaat %s, tasdiq qadami %s', coalesce(e #>> '{hujjat,xat}', '0'), coalesce(e #>> '{hujjat,murojaat}', '0'), coalesce(e #>> '{hujjat,zanjir}', '0'))); v_max := greatest(v_max, 1); end if;
    v_n := coalesce((e #>> '{solishtiruv,yangi}')::integer, 0);
    if v_n > 0 then bands := bands || public._t2_ai_band_v1('solishtiruv', 1, format('Solishtiruvda yangi farqlar (24 soat): %s ta (jami ochiq %s)', v_n, coalesce(e #>> '{solishtiruv,ochiq}', '0'))); v_max := greatest(v_max, 1); end if;
    v_sar := 'Kunlik xulosa: ' || case when jsonb_array_length(bands) = 0 then 'diqqat talab qiladigan narsa yo''q' else jsonb_array_length(bands) || ' ta band' end;
  elsif p_ishchi = 'hujjat_tekshiruvchi' then
    v_m := 0;
    for e in select x from jsonb_array_elements(p_f) x loop
      continue when e ->> 'xato' is not null;
      v_n := 0; v_txt := '';
      for k in select unnest(array['narxsiz', 'hajm_oshgan', 'asosiz', 'narx_farq', 'faktsiz', 'takror']) loop
        if coalesce((e #>> array['kamchilik', k, 'soni'])::integer, 0) > 0 then
          v_n := v_n + 1;
          v_txt := v_txt || case when v_txt = '' then '' else '; ' end || format('%s: %s', replace(k, '_', ' '), e #>> array['kamchilik', k, 'soni']);
        end if;
      end loop;
      if coalesce((e #>> '{podval,yoq}')::boolean, false) then v_n := v_n + 1; v_txt := v_txt || case when v_txt = '' then '' else '; ' end || 'podval yo''q'; end if;
      if coalesce((e #>> '{podval,farq}')::boolean, false) then v_n := v_n + 1; v_txt := v_txt || case when v_txt = '' then '' else '; ' end || 'podval jami hujjatdan farq qiladi'; end if;
      if v_n > 0 then
        v_m := v_m + 1;
        bands := bands || public._t2_ai_band_v1('f2_kamchilik', case when coalesce((e #>> '{kamchilik,narxsiz,soni}')::integer, 0) > 0 or coalesce((e #>> '{kamchilik,hajm_oshgan,soni}')::integer, 0) > 0 then 2 else 1 end,
          format('F2 %s (akt %s, %s qator): %s', e ->> 'raqam', e ->> 'akt_id', e ->> 'qator_soni', v_txt), e -> 'kamchilik');
        v_max := greatest(v_max, case when coalesce((e #>> '{kamchilik,narxsiz,soni}')::integer, 0) > 0 or coalesce((e #>> '{kamchilik,hajm_oshgan,soni}')::integer, 0) > 0 then 1 else 0 end);
      end if;
    end loop;
    v_sar := case when jsonb_array_length(p_f) = 0 then 'F2 qoralamasi topilmadi' when v_m = 0 then 'F2 tekshiruvi: kamchilik topilmadi' else format('F2 tekshiruvi: %s ta hujjatda kamchilik', v_m) end;
  elsif p_ishchi = 'aosr_tekshiruvchi' then
    v_m := 0;
    for e in select x from jsonb_array_elements(p_f) x loop
      continue when e ->> 'xato' is not null;
      v_n := coalesce((e #>> '{yashirin,aktsiz}')::integer, 0);
      if v_n > 0 then
        v_m := v_m + 1;
        bands := bands || public._t2_ai_band_v1('aosr_yetishmaydi', 1,
          format('Obyekt %s: AOSR bog''lanmagan yashirin ish qatorlari %s ta (AOSR jami %s, imzosiz %s)', e ->> 'obyekt_nom', v_n, coalesce(e #>> '{aosr,soni}', '0'), coalesce(e #>> '{aosr,imzosiz}', '0')),
          coalesce(e #> '{yashirin,namuna}', '[]'::jsonb));
        v_max := 1;
      end if;
    end loop;
    v_sar := case when jsonb_array_length(p_f) = 0 then 'AOSR: yashirin ish yetishmovchiligi topilmadi' when v_m = 0 then 'AOSR: yetishmovchilik yo''q' else format('AOSR yetishmovchiligi: %s ta obyektda', v_m) end;
  elsif p_ishchi = 'narx_kuzatuvchi' then
    v_m := 0;
    for e in select x from jsonb_array_elements(p_f) x loop
      continue when e ->> 'xato' is not null;
      v_n := coalesce((e #>> '{narxsiz,soni}')::integer, 0); v_old := coalesce((e #>> '{eskirgan,soni}')::integer, 0);
      if v_n > 0 or v_old > 0 then
        v_m := v_m + 1;
        bands := bands || public._t2_ai_band_v1('narx', case when v_n > 0 then 1 else 0 end,
          format('Obyekt %s: narxsiz %s ta (taklifli %s), manbadan >10%% farq qiladigan %s ta', e ->> 'obyekt_nom', v_n, coalesce(e #>> '{narxsiz,taklifli}', '0'), v_old),
          coalesce(e #> '{narxsiz,namuna}', '[]'::jsonb));
        v_max := greatest(v_max, case when v_n > 0 then 1 else 0 end);
      end if;
    end loop;
    v_sar := case when jsonb_array_length(p_f) = 0 then 'Narxsiz resurs topilmadi' when v_m = 0 then 'Narx kuzatuvi: muammo yo''q' else format('Narx kuzatuvi: %s ta obyektda narx taklifi', v_m) end;
  elsif p_ishchi = 'tizim_sogligi' then
    e := p_f -> 0;
    if jsonb_array_length(coalesce(e -> 'friksiya_xato', '[]'::jsonb)) > 0 then bands := bands || public._t2_ai_band_v1('friksiya', 1, 'Ishqalanish: oxirgi 7 kunda eng ko''p xato bergan amallar', e -> 'friksiya_xato'); v_max := greatest(v_max, 1); end if;
    if coalesce((e #>> '{signal,yangi_7k}')::integer, 0) > coalesce((e #>> '{signal,avvalgi_7k}')::integer, 0) * 1.5 + 5 then
      bands := bands || public._t2_ai_band_v1('signal', 1, format('Signallar o''sdi: 7 kunda %s (oldingi hafta %s), jami ochiq %s', e #>> '{signal,yangi_7k}', e #>> '{signal,avvalgi_7k}', e #>> '{signal,ochiq}')); v_max := greatest(v_max, 1);
    end if;
    v_n := coalesce((e #>> '{hajm,mb}')::integer, 0);
    if v_n >= 450 then bands := bands || public._t2_ai_band_v1('hajm', case when v_n >= 480 then 2 else 1 end, format('Baza hajmi %s MB (chegara %s MB)', v_n, e #>> '{hajm,chegara_mb}')); v_max := greatest(v_max, case when v_n >= 480 then 2 else 1 end); end if;
    if coalesce((e #>> '{solishtiruv,yangi_7k}')::integer, 0) > 0 then bands := bands || public._t2_ai_band_v1('solishtiruv', 0, format('Solishtiruv: 7 kunda yangi farq %s, jami ochiq %s', e #>> '{solishtiruv,yangi_7k}', e #>> '{solishtiruv,ochiq}')); end if;
    if coalesce((e #>> '{ai,xato_7k}')::integer, 0) + coalesce((e #>> '{ish,xato_7k}')::integer, 0) > 0 then
      bands := bands || public._t2_ai_band_v1('ai', 1, format('AI: 7 kunda model xatosi %s, ishchi xatosi %s, limitga tushgan ish %s', e #>> '{ai,xato_7k}', e #>> '{ish,xato_7k}', e #>> '{ish,limit_7k}')); v_max := greatest(v_max, 1);
    end if;
    if jsonb_array_length(coalesce(e -> 'sekin', '[]'::jsonb)) > 0 then bands := bands || public._t2_ai_band_v1('sekin', 1, 'Sekin so''rovlar (o''rtacha > 1 s)', e -> 'sekin'); v_max := greatest(v_max, 1); end if;
    v_sar := 'Tizim sog''ligi: ' || case when jsonb_array_length(bands) = 0 then 'jiddiy muammo yo''q' else jsonb_array_length(bands) || ' ta band' end;
  elsif p_ishchi = 'internet_kuzatuvchi' then
    v_m := 0; v_old := 0;
    for e in select x from jsonb_array_elements(p_f) x loop
      if e ->> 'holat' = 'ozgardi' then
        v_m := v_m + 1;
        bands := bands || public._t2_ai_band_v1('manba_ozgardi', 1, format('Manba o''zgardi: %s', left(coalesce(e ->> 'nom', '?'), 80)),
          jsonb_build_array(jsonb_build_object('id', e -> 'id', 'url', e ->> 'url', 'holat', e ->> 'holat')));
      elsif e ->> 'holat' = 'yangi' then
        bands := bands || public._t2_ai_band_v1('manba_yangi', 0, format('Manba birinchi marta o''qildi (asos saqlandi): %s', left(coalesce(e ->> 'nom', '?'), 80)));
      elsif e ->> 'holat' = 'xato' then
        v_old := v_old + 1;
        bands := bands || public._t2_ai_band_v1('manba_xato', 0, format('Manba yuklanmadi: %s (%s)', left(coalesce(e ->> 'nom', '?'), 80), left(coalesce(e ->> 'xato', ''), 120)));
      end if;
    end loop;
    v_max := case when v_m > 0 then 1 else 0 end;
    v_sar := case when jsonb_array_length(p_f) = 0 then 'Internet kuzatuvi: tekshiriladigan manba yo''q'
                  else format('Internet kuzatuvi: %s manba tekshirildi, %s o''zgardi, %s xato', jsonb_array_length(p_f), v_m, v_old) end;
  end if;
  v_txt := (select string_agg('- ' || (b ->> 'matn'), E'\n') from jsonb_array_elements(bands) b);
  return jsonb_build_object('sarlavha', v_sar, 'xulosa', coalesce(v_txt, 'Diqqat talab qiladigan narsa topilmadi.'), 'ustuvorlik', v_max, 'bandlar', bands);
end $$;


create or replace function public.t2_ai_jadval_v1() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare s record; r jsonb; i record; v_q integer := 0; v_y integer := 0; v_t integer := 0; v_o integer := 0; v_bor boolean;
begin
  for s in select z.*, w.doira from public.t2_ai_sozlama z join public.t2_ai_ishchi w on w.kod = z.ishchi_kod and w.faol
            where z.yoqilgan and z.jadval <> 'qolda'
              and extract(hour from (now() at time zone 'utc')) >= z.soat
              and (z.jadval = 'kunlik' or extract(isodow from (now() at time zone 'utc')) = 1)
              and not exists (select 1 from public.t2_ai_ish j where j.kompaniya_id is not distinct from z.kompaniya_id and j.ishchi_kod = z.ishchi_kod and j.manba = 'jadval'
                               and j.yaratildi >= case when z.jadval = 'kunlik' then date_trunc('day', now()) else now() - interval '6 days' end) loop
    begin
      if s.ishchi_kod = 'internet_kuzatuvchi' then
        select exists (select 1 from public.t2_agent_kuzatuv_url k where k.faol and (k.oxirgi_vaqt is null or k.oxirgi_vaqt <= now() - make_interval(hours => k.chastota_soat))) into v_bor;
        continue when not v_bor;
      end if;
      r := public.t2_ai_ish_navbat_v1(s.actor_id, s.kompaniya_id, s.ishchi_kod, '{}'::jsonb, gen_random_uuid(), 'jadval');
      if coalesce((r ->> 'ok')::boolean, false) and r -> 'takror' is null then v_q := v_q + 1; end if;
    exception when others then null;     -- bitta ishchi xatosi boshqalarini to'xtatmaydi
    end;
  end loop;
  -- SQL ishchilar (internet bundan tashqari: u tarmoq kerak)
  for i in select j.id from public.t2_ai_ish j where j.holat = 'navbatda' and j.ishchi_kod <> 'internet_kuzatuvchi' order by j.id limit 20 loop
    begin perform public.t2_ai_ish_yur_v1(i.id); v_y := v_y + 1; exception when others then null; end;
  end loop;
  -- tiqilib qolgan ishlar: 15 daqiqadan oshgan 'ishlayapti' -> qayta navbat (3 urinishdan keyin xato); AI qadami ham
  update public.t2_ai_ish set holat = case when urinish >= 3 then 'xato' else 'navbatda' end, xato_kod = case when urinish >= 3 then 'URINISH_KOP' else xato_kod end,
         tugadi = case when urinish >= 3 then now() else tugadi end, faktlar = case when urinish >= 3 then '[]'::jsonb else faktlar end
   where holat = 'ishlayapti' and coalesce(boshlandi, yaratildi) < now() - interval '15 minutes';
  get diagnostics v_t = row_count;
  update public.t2_ai_ish set ai_holat = 'kutilmoqda' where ai_holat = 'ishlayapti' and coalesce(ai_vaqt, yaratildi) < now() - interval '15 minutes';
  -- qabul qilinmagan (yangi/o'qildi/rad) natija 30 kunda avtomatik o'chadi; qabul qilingani ishi bilan birga 45 kunda
  delete from public.t2_ai_natija where holat in ('yangi', 'oqildi', 'rad') and yaratildi < now() - interval '30 days';
  delete from public.t2_ai_ish where yaratildi < now() - interval '45 days';
  get diagnostics v_o = row_count;
  return jsonb_build_object('ok', true, 'navbatga', v_q, 'bajarildi', v_y, 'tiklandi', v_t, 'ochirildi', v_o);
end $$;

create or replace function public.t2_ai_ol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bolim text, p_filtr jsonb default '{}'::jsonb) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare g jsonb; v jsonb; v_doira text; v_lim int; v_tl numeric; v_bu numeric; v_id bigint;
begin
  g := public.t2_agent_scope_guard_v1(p_actor_id, p_kompaniya_id);
  if not (g ->> 'ok')::boolean then return g; end if;
  if not public._t2_ai_rol_ok_v1(g ->> 'rol', false) then return jsonb_build_object('ok', false, 'code', 'WRITE_ROLE_REQUIRED'); end if;
  v_doira := case when p_kompaniya_id is null then 'tizim' else 'kompaniya' end;
  p_filtr := coalesce(p_filtr, '{}'::jsonb);
  if p_bolim = 'ishchilar' then
    select coalesce(jsonb_agg(jsonb_build_object('kod', w.kod, 'nom', w.nom, 'tavsif', w.tavsif, 'doira', w.doira, 'ai_bor', w.ai_bor, 'model_daraja', w.model_daraja, 'sukut_jadval', w.sukut_jadval,
        'vositalar', to_jsonb(w.vositalar), 'kirish', w.kirish,
        'yoqilgan', coalesce(s.yoqilgan, false), 'jadval', coalesce(s.jadval, 'qolda'), 'soat', coalesce(s.soat, 1), 'ai_xulosa', coalesce(s.ai_xulosa, true), 'max_token_ish', coalesce(s.max_token_ish, 3000),
        'oxirgi', (select jsonb_build_object('id', j.id, 'holat', j.holat, 'ai_holat', j.ai_holat, 'yaratildi', j.yaratildi, 'tugadi', j.tugadi, 'xato_kod', j.xato_kod,
                          'natija_id', (select n.id from public.t2_ai_natija n where n.ish_id = j.id))
                     from public.t2_ai_ish j where j.kompaniya_id is not distinct from p_kompaniya_id and j.ishchi_kod = w.kod order by j.id desc limit 1),
        'yangi_natija', (select count(*) from public.t2_ai_natija n where n.kompaniya_id is not distinct from p_kompaniya_id and n.ishchi_kod = w.kod and n.holat = 'yangi'))
        order by w.kod), '[]'::jsonb)
      into v from public.t2_ai_ishchi w left join public.t2_ai_sozlama s on s.ishchi_kod = w.kod and coalesce(s.kompaniya_id, 0) = coalesce(p_kompaniya_id, 0)
     where w.faol and w.doira = v_doira;
    return jsonb_build_object('ok', true, 'bolim', 'ishchilar', 'doira', v_doira, 'royxat', v);
  elsif p_bolim = 'inbox' then
    select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'ish_id', n.ish_id, 'ishchi_kod', n.ishchi_kod, 'sarlavha', n.sarlavha, 'xulosa', n.xulosa, 'quruq', n.quruq, 'ustuvorlik', n.ustuvorlik,
        'bandlar', n.bandlar, 'holat', n.holat, 'yaratildi', n.yaratildi, 'ish_holat', j.holat, 'ai_holat', j.ai_holat,
        'kirish_token', j.kirish_token, 'chiqish_token', j.chiqish_token, 'model', j.model) order by n.id desc), '[]'::jsonb)
      into v from (select * from public.t2_ai_natija x where x.kompaniya_id is not distinct from p_kompaniya_id and (coalesce(p_filtr ->> 'holat', '') = '' or x.holat = p_filtr ->> 'holat') order by x.id desc limit 30) n
      join public.t2_ai_ish j on j.id = n.ish_id;
    return jsonb_build_object('ok', true, 'bolim', 'inbox', 'royxat', v,
      'yangi', (select count(*) from public.t2_ai_natija x where x.kompaniya_id is not distinct from p_kompaniya_id and x.holat = 'yangi'));
  elsif p_bolim = 'sarf' then
    select coalesce(jsonb_agg(jsonb_build_object('ishchi', z.profil_kod, 'chaqiruv', z.n, 'token', z.tok, 'xato', z.xato) order by z.tok desc), '[]'::jsonb) into v
      from (select s.profil_kod, count(*) as n, coalesce(sum(s.mijoz_token), 0) as tok, count(*) filter (where not s.muvaffaqiyat) as xato
              from public.t2_agent_sarf s where s.kompaniya_id is not distinct from p_kompaniya_id and s.amal = 'ai_ishchi' and s.vaqt >= date_trunc('month', now()) group by s.profil_kod) z;
    select z.oylik_token_limit into v_tl from public.t2_agent_kompaniya_sozlama z where z.kompaniya_id = p_kompaniya_id;
    select b.oylik_limit_usd into v_bu from public.t2_agent_byudjet b where b.kompaniya_id is not distinct from p_kompaniya_id and b.faol;
    return jsonb_build_object('ok', true, 'bolim', 'sarf', 'oy_boshi', date_trunc('month', now()), 'ishchilar', v,
      'oy_token_ishchi', (select coalesce(sum(s.mijoz_token), 0) from public.t2_agent_sarf s where s.kompaniya_id is not distinct from p_kompaniya_id and s.amal = 'ai_ishchi' and s.vaqt >= date_trunc('month', now())),
      'oy_token_jami', (select coalesce(sum(s.mijoz_token), 0) from public.t2_agent_sarf s where s.kompaniya_id is not distinct from p_kompaniya_id and s.vaqt >= date_trunc('month', now())),
      'token_limit', v_tl, 'byudjet_usd', v_bu, 'fon_foiz', (select l.fon_foiz from public.t2_ai_limit l where l.id = 1), 'sarf_usd', public._t2_agent_oy_sarfi_v1(p_kompaniya_id),
      'token_balans', case when p_kompaniya_id is null then null else public.t2_token_balans(p_kompaniya_id) end,
      'ishlar', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'ishchi', j.ishchi_kod, 'holat', j.holat, 'ai_holat', j.ai_holat, 'kirish_token', j.kirish_token, 'chiqish_token', j.chiqish_token, 'model', j.model, 'yaratildi', j.yaratildi) order by j.id desc), '[]'::jsonb)
                   from (select * from public.t2_ai_ish x where x.kompaniya_id is not distinct from p_kompaniya_id order by x.id desc limit 20) j));
  elsif p_bolim = 'manbalar' then
    if p_kompaniya_id is not null then return jsonb_build_object('ok', false, 'code', 'GLOBAL_SCOPE_DENIED'); end if;
    select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'url', k.url, 'domen', k.domen, 'nom', k.nom, 'maqsad', k.maqsad, 'tur', k.tur, 'chastota_soat', k.chastota_soat, 'faol', k.faol,
        'oxirgi_vaqt', k.oxirgi_vaqt, 'oxirgi_holat', k.oxirgi_holat, 'domen_ruxsat', exists (select 1 from public.t2_agent_manba m where m.domen = k.domen and m.faol)) order by k.id), '[]'::jsonb)
      into v from public.t2_agent_kuzatuv_url k;
    return jsonb_build_object('ok', true, 'bolim', 'manbalar', 'royxat', v,
      'yangiliklar', (select count(*) from public.t2_osuvchi_taklif t where t.tur = 'internet' and t.holat = 'yangi'));
  end if;
  return jsonb_build_object('ok', false, 'code', 'BOLIM_NOMALUM');
end $$;

create or replace function public.t2_ai_natija_holat_v1(p_actor_id bigint, p_natija_id bigint, p_holat text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare n public.t2_ai_natija%rowtype; g jsonb; v_prev jsonb; v_res jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_agent_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  if p_holat not in ('oqildi', 'bajarildi', 'rad') then return jsonb_build_object('ok', false, 'code', 'HOLAT_INVALID'); end if;
  select * into n from public.t2_ai_natija where id = p_natija_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  g := public.t2_agent_scope_guard_v1(p_actor_id, n.kompaniya_id);
  if not (g ->> 'ok')::boolean then return g; end if;
  if not public._t2_ai_rol_ok_v1(g ->> 'rol', false) then return jsonb_build_object('ok', false, 'code', 'WRITE_ROLE_REQUIRED'); end if;
  update public.t2_ai_natija set holat = p_holat, holat_actor_id = p_actor_id, holat_vaqt = now() where id = n.id and (holat = 'yangi' or p_holat = 'bajarildi' or (p_holat = 'rad' and holat = 'oqildi'));
  v_res := jsonb_build_object('ok', true, 'id', n.id, 'holat', p_holat);
  insert into public.t2_agent_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'ai_natija_holat', v_res);
  return v_res;
end $$;

-- ---------------------------------------------------------------- huquqlar (yangi funksiya yo'q; mavjudlar uchun qayta tasdiq)
do $grant$ declare f text; begin
  foreach f in array array['public._t2_ai_faktlar_v1(text,bigint,text)', 'public._t2_ai_bolaklar_v1(text,bigint,jsonb)', 'public._t2_ai_quruq_v1(text,jsonb)',
    'public.t2_ai_jadval_v1()', 'public.t2_ai_ol_v1(bigint,bigint,text,jsonb)', 'public.t2_ai_natija_holat_v1(bigint,bigint,text,uuid)'] loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
    execute 'grant execute on function ' || f || ' to service_role';
  end loop;
end $grant$;
