-- 20270204000900 — NARX-DINAMIKA R1 (egasi qarori B, 2026-12-04): direktor uchun «Real foyda / zarar» — obyekt qiymati TANLANGAN narx manbasida,
-- ustama (накладные) JONLI qayta hisoblanadi, haqiqiy xarajat (ombor prixodi + buxgalteriya xarajati) bilan solishtiriladi.
-- FAQAT O'QISH (stable). Yangi jadval YO'Q, trigger YO'Q. Mavjud pul funksiyalari O'ZGARTIRILMAYDI (faqat chaqiriladi):
--   _t2_summa_paket_kesh_v1 (smeta / F2 paketi, tayyor hisob), _t2_summa_agg_v1 (kategoriya yig'indisi), _t2_obyekt_nk_v1 (ustama koeffitsientlari),
--   _t2_summa_paket_hisob_v1 (kaskad: ЧЕЛ/МАШ/МАТ/ОБ -> ИТОГО-4 -> НDS). Yangi formula yo'q: tanlangan manbadagi narx farqi (hajm × (yangi − smeta narx))
--   kategoriya yig'indisiga qo'shiladi va o'sha YAGONA kaskaddan o'tadi (narx farqi 0 bo'lsa natija smeta paketiga aynan teng — acceptance/pglite).
-- Narx manbalari (p_manba): smeta | katalog (choraklik, t2_narx_manba tur=katalog; ixtiyoriy yil/kvartal) | birja (o'z RFQ larimizga takliflar)
--   | prixod (shu obyektning ombor kirimi: t2_sklad_harakat.narx yoki t2_ombor_narx_keyin) | faktura (t2_narx_manba tur=faktura).
-- Hudud: p_hudud yoki t2_obyekt.hudud; boshqa hududning narxi HECH QACHON ishlatilmaydi; hududsiz narx «hudud noma'lum» deb sanaladi.
-- Pul qoidalari: null = noma'lum (0 emas): narxi topilmagan qator smeta narxida qoladi va qamrovda alohida sanaladi; qamrov 0 bo'lsa joriy qiymat = null.
--   QQS alohida (paketda qqs); NDS bilan yoki noma'lum narx (nds_holati) ishlatilmaydi — o'tkazib yuboriladi va sanaladi (1.12 bilan bo'linmaydi).
--   Ustamasiz va ustamali ALOHIDA; xarajat (prixod/xarajat) QQS siz. Foyda faqat xarajat to'liq bo'lsa; aks holda null (+ nimasi yetishmasligi).
-- Yengillik: bitta obyekt; t2_qator obyekt indeksi bo'yicha; narx qidirish noyob kalitlar bo'yicha (mavjud indekslar); ikkita kichik qisman indeks (platforma qatorlari).
begin;

-- Platforma narx qatorlari (kompaniya_id NULL) uchun kichik QISMAN indekslar (prodda bunday qatorlar R2 ga chiqarilgan -> deyarli bo'sh indeks).
create index if not exists t2_narx_manba_qator_plat_kod_idx on public.t2_narx_manba_qator (kod_key) where kompaniya_id is null and kod_key is not null and kod_key <> '';
create index if not exists t2_narx_manba_qator_plat_nom_idx on public.t2_narx_manba_qator (nom_key, birlik_key) where kompaniya_id is null;

-- Markaziy pul yordamchilari (egasi tasdig'i 2026-12-04; HISOB_YADRO_SQL ga ro'yxatdan o'tkazilgan): rahbar paneli «farq/yaxlitlash» arifmetikasi FAQAT shu yerda.
-- null = noma'lum: ikki tomondan biri null bo'lsa natija null (0 emas). Yaxlitlash: numeric round(x, 2) (yarim tiyin — noldan uzoqqa), eski satrlik round bilan aynan bir xil.
create or replace function public._t2_pul_yaxlit_v1(a numeric) returns numeric language sql immutable parallel safe set search_path = public, pg_temp
as $$ select round(a, 2) $$;
create or replace function public._t2_pul_farq_v1(a numeric, b numeric) returns numeric language sql immutable parallel safe set search_path = public, pg_temp
as $$ select case when a is null or b is null then null else round(a - b, 2) end $$;
revoke all on function public._t2_pul_yaxlit_v1(numeric) from public, anon, authenticated;
revoke all on function public._t2_pul_farq_v1(numeric, numeric) from public, anon, authenticated;
grant execute on function public._t2_pul_yaxlit_v1(numeric), public._t2_pul_farq_v1(numeric, numeric) to service_role;

create or replace function public.t2_rahbar_pult_pnl_v1(
  p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint,
  p_manba text default 'smeta', p_hudud text default null, p_yil integer default null, p_kvartal integer default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp
as $fn$
declare
  v_o record; v_hudud_ob text; v_h text; v_h_manba text;
  v_nk jsonb; v_agg jsonb; v_agg1 jsonb; v_p0 jsonb; v_p1 jsonb; v_f2 jsonb; v_nkj jsonb;
  c record; f record; d jsonb := '{}'::jsonb; k text; v_joriy jsonb := null; v_farq jsonb := null; v_qamrov jsonb := null;
  v_den_summa numeric; v_num_summa numeric; v_foiz numeric; v_bor_manba boolean := true;
  v_prix_jami numeric; v_prix_soni int; v_prix_narxsiz int; v_bux jsonb := '{}'::jsonb; v_bux_soni int := 0;
  v_k jsonb := '{}'::jsonb; v_man jsonb := '{}'::jsonb; v_yet text[] := '{}'; v_jami numeric; v_toliq boolean; v_fakt jsonb; v_foyda jsonb;
  v_x numeric; v_c0 numeric; kk text;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  if p_obyekt_id is null then return jsonb_build_object('ok', false, 'code', 'OBYEKT_KERAK'); end if;
  if p_manba is null or p_manba not in ('smeta', 'katalog', 'birja', 'prixod', 'faktura') then
    return jsonb_build_object('ok', false, 'code', 'MANBA_NOTOGRI'); end if;
  if (p_yil is not null and p_yil not between 2000 and 2100) or (p_kvartal is not null and p_kvartal not between 1 and 4) then
    return jsonb_build_object('ok', false, 'code', 'DAVR_NOTOGRI'); end if;
  select o.id, o.nom, o.hudud into v_o from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'OBYEKT_SCOPE_MISMATCH'); end if;

  v_hudud_ob := nullif(lower(btrim(coalesce(v_o.hudud, ''))), '');
  v_h := nullif(lower(btrim(coalesce(p_hudud, ''))), '');
  v_h_manba := case when v_h is not null then 'parametr' when v_hudud_ob is not null then 'obyekt' else null end;
  v_h := coalesce(v_h, v_hudud_ob);

  v_nkj := public._t2_obyekt_nk_v1(p_obyekt_id);
  v_nk := v_nkj->'nk';
  select p.paket into v_p0 from public._t2_summa_paket_kesh_v1(array[p_obyekt_id], 'smeta') p limit 1;
  select p.paket into v_f2 from public._t2_summa_paket_kesh_v1(array[p_obyekt_id], 'f2') p limit 1;

  -- ───────── Joriy qiymat: tanlangan manbadagi narx (faqat smeta bo'lmasa) ─────────
  if p_manba = 'smeta' then
    v_joriy := v_p0;
    v_qamrov := jsonb_build_object('manba', 'smeta', 'foiz_summa', 100, 'toliq', true);
  elsif v_p0 is not null and v_nk is not null then
    -- Manba jadvallari mavjudmi (hali qo'llanmagan migratsiyalar bo'lsa — «manba yo'q», xato emas).
    v_bor_manba := case p_manba
      when 'katalog' then to_regclass('public.t2_narx_manba_qator') is not null and to_regclass('public.t2_narx_manba') is not null
      when 'faktura' then to_regclass('public.t2_narx_manba_qator') is not null and to_regclass('public.t2_narx_manba') is not null
      when 'birja'   then to_regclass('public.t2_birja_taklif_qator') is not null and to_regclass('public.t2_birja_rfq_qator') is not null and to_regclass('public.t2_birja_taklif') is not null
      else to_regclass('public.t2_sklad_harakat') is not null end;
    if not v_bor_manba then
      v_qamrov := jsonb_build_object('manba', p_manba, 'manba_yoq', true, 'foiz_summa', null, 'toliq', false);
    else
      select agg into v_agg from public._t2_summa_agg_v1(array[p_obyekt_id], 'smeta') where obyekt_id = p_obyekt_id;

      execute $q$
        with recursive
        bolim0 as (
          select y.qator_id as id from public.t2_svod_yaxlit y
           where y.faol and y.obyekt_id = $1
             and exists (select 1 from public.t2_qator qq where qq.id = y.qator_id and qq.versiya_holat = 'faol'
                          and public.t2_qator_asl_v1(qq.change_type, qq.qoshimcha, qq.zamena))
        ),
        bolim_ost as (select id from bolim0 union select q.id from public.t2_qator q join bolim_ost b on q.ota_id = b.id),
        l as (
          select q.id, q.kat, q.hajm, q.narx, q.summa, public.t2_resurs_nom_kalit(q.kod) as kk, q.nom_key, q.birlik_key
            from public.t2_qator q
           where q.obyekt_id = $1 and q.versiya_holat = 'faol' and q.tur in ('rs', 'mat', 'ob')
             and public.t2_qator_asl_v1(q.change_type, q.qoshimcha, q.zamena)
             and not exists (select 1 from public.t2_qator c where c.ota_id = q.id)
             and not exists (select 1 from bolim_ost b where b.id = q.id)
        ),
        kalit as (select distinct l.kk, l.nom_key, l.birlik_key from l),
        cand as (
          -- choraklik katalog / buxgalteriya fakturasi: t2_narx_manba(_qator)
          select kl.kk, kl.nom_key, kl.birlik_key, z.narx, z.sana, z.nds, z.h
            from kalit kl
            cross join lateral (
              select b.narx, b.sana, b.nds,
                     case when b.hud is null then 'nomalum' when $3::text is null then 'boshqa' when lower(btrim(b.hud)) = $3::text then 'mos' else 'boshqa' end as h
                from (
                  select mq.narx, mq.hudud as hud, coalesce(mq.nds_holati, m.nds_holati) as nds,
                         coalesce(m.sana, case when coalesce(mq.yil, m.yil) is not null
                                               then make_date(coalesce(mq.yil, m.yil)::int, (coalesce(mq.kvartal, m.kvartal, 1) - 1) * 3 + 1, 1) end) as sana,
                         mq.id as qid
                    from (
                      select * from public.t2_narx_manba_qator x where x.kompaniya_id = $2 and kl.kk <> '' and x.kod_key = kl.kk and x.narx is not null and not x.sarlavha
                      union all
                      select * from public.t2_narx_manba_qator x where x.kompaniya_id = $2 and x.nom_key = kl.nom_key and x.birlik_key is not distinct from kl.birlik_key and x.narx is not null and not x.sarlavha
                      union all
                      select * from public.t2_narx_manba_qator x where x.kompaniya_id is null and kl.kk <> '' and x.kod_key = kl.kk and x.narx is not null and not x.sarlavha
                      union all
                      select * from public.t2_narx_manba_qator x where x.kompaniya_id is null and x.nom_key = kl.nom_key and x.birlik_key is not distinct from kl.birlik_key and x.narx is not null and not x.sarlavha
                    ) mq
                    join public.t2_narx_manba m on m.id = mq.manba_id and m.holat = 'faol'
                     and m.tur = case $4::text when 'katalog' then 'katalog' else 'faktura' end
                   where ($5::int is null or coalesce(mq.yil, m.yil) = $5) and ($6::int is null or coalesce(mq.kvartal, m.kvartal) = $6)
                ) b
               order by (b.nds = 'nds_siz') desc nulls last,
                        case when b.hud is null then 2 when $3::text is not null and lower(btrim(b.hud)) = $3::text then 1 else 3 end,
                        b.sana desc nulls last, b.qid desc
               limit 1
            ) z
           where $4::text in ('katalog', 'faktura')
          union all
          -- ombor prixodi: shu obyektning kirimlari (narx = t2_sklad_harakat.narx yoki keyin qo'yilgan t2_ombor_narx_keyin), QQS siz
          select kl.kk, kl.nom_key, kl.birlik_key, z.narx, z.sana, 'nds_siz', z.h
            from kalit kl
            cross join lateral (
              select p.narx, p.sana,
                     case when $3::text is null then 'boshqa' when lower(btrim(coalesce(p.hud, ''))) = '' then 'nomalum'
                          when lower(btrim(p.hud)) = $3::text then 'mos' else 'boshqa' end as h
                from (
                  select coalesce(nullif(h.narx, 0), nk.narx) as narx, h.sana, ob.hudud as hud, h.id
                    from public.t2_sklad_harakat h
                    join public.t2_obyekt ob on ob.id = h.obyekt_id
                    left join lateral (select kn.narx from public.t2_ombor_narx_keyin kn where kn.kompaniya_id = h.kompaniya_id and kn.harakat_id = h.id) nk on true
                   where h.obyekt_id = $1 and h.kompaniya_id = $2 and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol'
                     and public.t2_resurs_nom_kalit(h.nomi) = kl.nom_key and public.t2_resurs_birlik_kalit(h.birligi) is not distinct from kl.birlik_key
                     and coalesce(nullif(h.narx, 0), nk.narx) > 0
                ) p
               order by case when lower(btrim(coalesce(p.hud, ''))) = '' then 2 when $3::text is not null and lower(btrim(p.hud)) = $3::text then 1 else 3 end,
                        p.sana desc nulls last, p.id desc
               limit 1
            ) z
           where $4::text = 'prixod'
          union all
          -- birja: o'z RFQ larimizga kelgan takliflar (yutgan taklif birinchi, so'ng eng yangisi); birja hudud bermaydi -> «noma'lum»
          select kl.kk, kl.nom_key, kl.birlik_key, z.narx, z.sana, 'nds_siz', 'nomalum'
            from kalit kl
            cross join lateral (
              select b.narx, b.sana
                from (
                  select tq.narx, tq.yaratildi::date as sana, (rq.golib_taklif_qator_id = tq.id) as golib, tq.id as tid, rq.resurs_kodi, rq.nom, rq.birlik
                    from public.t2_birja_rfq_qator rq
                    join public.t2_birja_taklif_qator tq on tq.rfq_qator_id = rq.id
                    join public.t2_birja_taklif t on t.id = tq.taklif_id and t.holat in ('faol', 'berildi', 'golib')
                   where rq.kompaniya_id = $2
                   order by tq.id desc limit 5000
                ) b
               where (kl.kk <> '' and public.t2_resurs_nom_kalit(b.resurs_kodi) = kl.kk)
                  or (public.t2_resurs_nom_kalit(b.nom) = kl.nom_key and public.t2_resurs_birlik_kalit(b.birlik) is not distinct from kl.birlik_key)
               order by b.golib desc nulls last, b.sana desc nulls last, b.tid desc
               limit 1
            ) z
           where $4::text = 'birja'
        ),
        r as (
          select l.id, l.kat, l.hajm, l.narx as eski, l.summa, c.narx as yangi, c.sana, c.nds, c.h,
                 (c.narx is not null) as topildi,
                 (c.narx is not null and c.nds = 'nds_siz' and c.h in ('mos', 'nomalum')) as ishlatildi
            from l left join cand c on c.kk is not distinct from l.kk and c.nom_key is not distinct from l.nom_key and c.birlik_key is not distinct from l.birlik_key
        ),
        dl as (
          select r.*, case when r.ishlatildi and r.hajm is not null
                           then case when r.eski is not null then r.hajm * (r.yangi - r.eski) else r.hajm * r.yangi - coalesce(r.summa, 0) end end as delta,
                 case when r.kat = 'ЧЕЛ' then 'chel' when r.kat = 'МАШ' then 'mash' when r.kat = 'ОБ' then 'ob'
                      when r.kat in ('МАТ', 'М/К', 'КАБ', 'БЕЗСКЛАД') then 'mat' else 'nomalum' end as guruh
            from r
        )
        select
          count(*) as qator_soni,
          coalesce(sum(summa), 0) as den_summa,
          coalesce(sum(summa) filter (where delta is not null), 0) as num_summa,
          count(*) filter (where delta is not null) as narxli_soni,
          count(*) filter (where delta is not null and eski is null) as toldirilgan_soni,
          count(*) filter (where ishlatildi and hajm is null) as hajmsiz_soni,
          count(*) filter (where topildi and nds is distinct from 'nds_siz') as nds_otkazildi,
          count(*) filter (where topildi and nds = 'nds_siz' and h = 'boshqa') as hudud_boshqa,
          count(*) filter (where ishlatildi and h = 'mos') as hudud_mos,
          count(*) filter (where ishlatildi and h = 'nomalum') as hudud_nomalum,
          min(sana) filter (where delta is not null) as eng_eski_sana,
          max(sana) filter (where delta is not null) as eng_yangi_sana,
          coalesce(sum(delta) filter (where guruh = 'chel'), 0) as d_chel,
          coalesce(sum(delta) filter (where guruh = 'mash'), 0) as d_mash,
          coalesce(sum(delta) filter (where guruh = 'mat'), 0) as d_mat,
          coalesce(sum(delta) filter (where guruh = 'ob'), 0) as d_ob,
          coalesce(sum(delta) filter (where guruh = 'nomalum'), 0) as d_nomalum,
          coalesce(sum(delta) filter (where kat = 'М/К'), 0) as d_mk,
          coalesce(sum(delta) filter (where kat = 'КАБ'), 0) as d_kab,
          coalesce(sum(delta) filter (where kat = 'БЕЗСКЛАД'), 0) as d_bez
        from dl
      $q$ into c using p_obyekt_id, p_kompaniya_id, v_h, p_manba, p_yil, p_kvartal;

      v_den_summa := c.den_summa; v_num_summa := c.num_summa;
      v_foiz := case when v_den_summa > 0 then round(100 * v_num_summa / v_den_summa, 1) end;
      v_qamrov := jsonb_build_object('manba', p_manba, 'qator_soni', c.qator_soni, 'narxli_soni', c.narxli_soni,
        'narxsiz_soni', c.qator_soni - c.narxli_soni,
        'foiz_summa', v_foiz, 'foiz_soni', case when c.qator_soni > 0 then round(100.0 * c.narxli_soni / c.qator_soni, 1) end,
        'toliq', c.qator_soni > 0 and c.narxli_soni = c.qator_soni,
        'toldirilgan_soni', c.toldirilgan_soni, 'hajmsiz_soni', c.hajmsiz_soni,
        'nds_otkazildi', c.nds_otkazildi, 'hudud_boshqa', c.hudud_boshqa,
        'hudud_mos', c.hudud_mos, 'hudud_nomalum', c.hudud_nomalum,
        'eng_eski_sana', c.eng_eski_sana, 'eng_yangi_sana', c.eng_yangi_sana);
      if c.narxli_soni > 0 then
        v_agg1 := coalesce(v_agg, '{}'::jsonb);
        for k, v_x in select * from (values ('chel', c.d_chel), ('mash', c.d_mash), ('mat', c.d_mat), ('ob', c.d_ob),
                                            ('nomalum', c.d_nomalum), ('mk', c.d_mk), ('kab', c.d_kab), ('bez', c.d_bez)) z(a, b) loop
          v_agg1 := jsonb_set(v_agg1, array[k], to_jsonb(coalesce((v_agg1->>k)::numeric, 0) + v_x), true);
        end loop;
        v_p1 := public._t2_summa_paket_hisob_v1(v_agg1, v_nk);
        v_joriy := v_p1 || jsonb_build_object('olchov', 'joriy', 'manba', p_manba);
      end if;   -- narxli qator yo'q -> joriy = null (noma'lum), smeta narxi jimgina o'rniga qo'yilmaydi
    end if;
  end if;

  if v_joriy is not null and v_p0 is not null then
    v_farq := jsonb_build_object(
      'ustamali', public._t2_pul_farq_v1((v_joriy->>'ustamali')::numeric, (v_p0->>'ustamali')::numeric),
      'ustamasiz', public._t2_pul_farq_v1((v_joriy->>'ustamasiz')::numeric, (v_p0->>'ustamasiz')::numeric),
      'qqs', public._t2_pul_farq_v1((v_joriy->>'qqs')::numeric, (v_p0->>'qqs')::numeric),
      'qqs_bilan', public._t2_pul_farq_v1((v_joriy->>'qqs_bilan')::numeric, (v_p0->>'qqs_bilan')::numeric));
  end if;

  -- ───────── Haqiqiy xarajat (QQS siz): ombor prixodi + buxgalteriya xarajati ─────────
  select sum(h.obyomi * coalesce(nullif(h.narx, 0), kn.narx)) filter (where coalesce(nullif(h.narx, 0), kn.narx) is not null and h.obyomi is not null),
         count(*)::int,
         (count(*) filter (where coalesce(nullif(h.narx, 0), kn.narx) is null or h.obyomi is null))::int
    into v_prix_jami, v_prix_soni, v_prix_narxsiz
    from public.t2_sklad_harakat h
    left join lateral (select x.narx from public.t2_ombor_narx_keyin x where x.kompaniya_id = h.kompaniya_id and x.harakat_id = h.id) kn on true
   where h.obyekt_id = p_obyekt_id and h.kompaniya_id = p_kompaniya_id and h.operatsiya = 'prixod' and coalesce(h.holat, 'faol') = 'faol';

  select coalesce(jsonb_object_agg(z.kk, z.s), '{}'::jsonb), coalesce(sum(z.n), 0)::int into v_bux, v_bux_soni
    from (select coalesce(x.kat, 'KATSIZ') as kk, sum(x.summa) as s, count(*) as n
            from public.t2_xarajat x
           where x.kompaniya_id = p_kompaniya_id and x.obyekt_id = p_obyekt_id and coalesce(x.holat, 'faol') <> 'bekor'
           group by 1) z;

  -- Kategoriya bo'yicha: МАТ da buxgalteriya bo'lsa — o'sha; bo'lmasa prixod (ikki marta sanalmaydi).
  for kk in select unnest(array['ЧЕЛ', 'МАШ', 'МАТ', 'ОБ']) loop
    v_x := (v_bux->>kk)::numeric;
    if kk = 'МАТ' and v_x is null and v_prix_jami is not null then
      v_x := v_prix_jami; v_man := v_man || jsonb_build_object(kk, 'prixod');
    elsif v_x is not null then v_man := v_man || jsonb_build_object(kk, 'bux');
    end if;
    v_k := v_k || jsonb_build_object(kk, public._t2_pul_yaxlit_v1(v_x));
    v_c0 := coalesce((v_p0->'kesim'->>(case kk when 'ЧЕЛ' then 'chel' when 'МАШ' then 'mash' when 'МАТ' then 'mat' else 'ob' end))::numeric, 0);
    if v_c0 > 0 and (v_x is null or (kk = 'МАТ' and v_man->>kk = 'prixod' and coalesce(v_prix_narxsiz, 0) > 0)) then
      v_yet := v_yet || kk;
    end if;
  end loop;
  v_k := v_k || jsonb_build_object('KATSIZ', public._t2_pul_yaxlit_v1(case when v_bux ? 'KATSIZ' then (v_bux->>'KATSIZ')::numeric end),
                                    'SUB', public._t2_pul_yaxlit_v1(case when v_bux ? 'SUB' then (v_bux->>'SUB')::numeric end),
                                    'OTK', public._t2_pul_yaxlit_v1(case when v_bux ? 'OTK' then (v_bux->>'OTK')::numeric end));
  select sum(z.v::numeric) into v_jami from jsonb_each_text(v_k) z(k, v) where z.v is not null;
  v_toliq := v_p0 is not null and array_length(v_yet, 1) is null and (v_p0->>'ustamasiz')::numeric > 0;

  v_fakt := jsonb_build_object(
    'jami', public._t2_pul_yaxlit_v1(v_jami),
    'toliq', v_toliq, 'yetishmaydi', to_jsonb(v_yet), 'kesim', v_k, 'manba', v_man,
    -- Material: ikkala manba ALOHIDA (egasi 2026-12-04); farq = buxgalteriya − prixod, biri null bo'lsa farq null; asos: buxgalteriya, u null bo'lsa prixod.
    'mat', jsonb_build_object(
      'buxgalteriya', public._t2_pul_yaxlit_v1(case when v_bux ? 'МАТ' then (v_bux->>'МАТ')::numeric end),
      'prixod', public._t2_pul_yaxlit_v1(v_prix_jami),
      'prixod_narxsiz_soni', coalesce(v_prix_narxsiz, 0),
      'farq', public._t2_pul_farq_v1(case when v_bux ? 'МАТ' then (v_bux->>'МАТ')::numeric end, v_prix_jami),
      'asos', v_man->>'МАТ'),
    'prixod', jsonb_build_object('jami', public._t2_pul_yaxlit_v1(v_prix_jami),
                                 'soni', coalesce(v_prix_soni, 0), 'narxsiz_soni', coalesce(v_prix_narxsiz, 0)),
    'bux', jsonb_build_object('jami', (select sum(z.v::numeric) from jsonb_each_text(v_bux) z(k, v)), 'qator_soni', v_bux_soni));

  -- Foyda/zarar: yopilgan F2 (shartnoma narxi) − haqiqiy xarajat. Xarajat to'liq bo'lmasa — null (qisman son ko'rsatilmaydi).
  v_foyda := jsonb_build_object(
    'asos', 'f2_yopilgan_minus_xarajat',
    'toliq', v_toliq and v_f2 is not null,
    'ustamali', case when v_toliq and v_f2 is not null and v_jami is not null then public._t2_pul_farq_v1((v_f2->>'ustamali')::numeric, v_jami) end,
    'ustamasiz', case when v_toliq and v_f2 is not null and v_jami is not null then public._t2_pul_farq_v1((v_f2->>'ustamasiz')::numeric, v_jami) end,
    'sabab', case when v_f2 is null then 'f2_yoq' when v_p0 is null then 'smeta_yoq' when not v_toliq then 'xarajat_toliq_emas' else null end);

  return jsonb_build_object(
    'ok', true, 'versiya', 1, 'generated_at', now(),
    'obyekt', jsonb_build_object('id', v_o.id, 'nom', v_o.nom),
    'hudud', jsonb_build_object('qiymat', v_h, 'manba', v_h_manba),
    'manba', p_manba, 'davr', jsonb_build_object('yil', p_yil, 'kvartal', p_kvartal),
    'nk_manba', v_nkj->>'nk_manba',
    'smeta', v_p0, 'joriy', v_joriy, 'farq', v_farq, 'qamrov', v_qamrov,
    'f2', v_f2, 'fakt', v_fakt, 'foyda', v_foyda);
end $fn$;
revoke all on function public.t2_rahbar_pult_pnl_v1(bigint, bigint, bigint, text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.t2_rahbar_pult_pnl_v1(bigint, bigint, bigint, text, text, integer, integer) to service_role;
comment on function public.t2_rahbar_pult_pnl_v1(bigint, bigint, bigint, text, text, integer, integer) is
  'NARX-DINAMIKA R1: obyekt qiymati tanlangan narx manbasida (ustama jonli qayta hisob) va real foyda/zarar. O''qish; null=noma''lum; mavjud pul funksiyalari o''zgarmagan.';

commit;
