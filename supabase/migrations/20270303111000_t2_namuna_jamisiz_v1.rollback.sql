-- Rollback 20270303111000_t2_namuna_jamisiz_v1: 39 ta funksiya aynan avvalgi tanasiga qaytadi, trigger olib tashlanadi, t2_narx_markaz avvalgi ta'rifi.
-- t2_obyekt_jami dagi `namuna` ustuni QOLADI (ko'rinishdan ustunni faqat DROP bilan olish mumkin, unga bog'liq grantlar yo'qoladi; ortiqcha ustun hech narsani buzmaydi).
-- Ma'lumot o'zgarmaydi. Sayt eski versiyaga qaytarilgandan KEYIN qo'llanadi.
begin;
set local lock_timeout = '3s';

drop trigger if exists t2_akt_namuna_guard on public.t2_akt;
drop function if exists public._t2_akt_namuna_guard_v1();

do $mig$
declare r record; d text; v_n integer; v_oid oid;
begin
  for r in select * from (values
    -- Rahbar, pul va kompaniya jamlari
    ('t2_boss_decision_v1', 2, $n$from public.t2_obyekt where kompaniya_id=k.id and holat='faol' and not namuna$n$, $n$from public.t2_obyekt where kompaniya_id=k.id and holat='faol'$n$),
    ('t2_boss_decision_v1', 2, $n$where o.kompaniya_id=p_kompaniya_id and o.holat='faol' and not o.namuna$n$, $n$where o.kompaniya_id=p_kompaniya_id and o.holat='faol'$n$),
    ('t2_boss_dashboard_v1', 2, $n$o.kompaniya_id=k.id and o.holat='faol' and not o.namuna$n$, $n$o.kompaniya_id=k.id and o.holat='faol'$n$),
    ('t2_boss_dashboard_v1', 2, $n$where a.kompaniya_id=p_kompaniya_id and a.tur='f2' and a.holat<>'bekor' and not exists (select 1 from public.t2_obyekt nm where nm.id = a.obyekt_id and nm.namuna)$n$, $n$where a.kompaniya_id=p_kompaniya_id and a.tur='f2' and a.holat<>'bekor'$n$),
    ('t2_boss_dashboard_v1', 2, $n$where oj.kompaniya_id=p_kompaniya_id and oj.loyiha_id=lr.id and not exists (select 1 from public.t2_obyekt nm where nm.id = oj.id and nm.namuna)$n$, $n$where oj.kompaniya_id=p_kompaniya_id and oj.loyiha_id=lr.id$n$),
    ('t2_rahbar_pult_v1', 2, $n$from public.t2_akt a where a.kompaniya_id = p_kompaniya_id and a.tur = 'f2' and not exists (select 1 from public.t2_obyekt nm where nm.id = a.obyekt_id and nm.namuna);$n$, $n$from public.t2_akt a where a.kompaniya_id = p_kompaniya_id and a.tur = 'f2';$n$),
    ('t2_rahbar_pult_v1', 2, $n$where o.kompaniya_id = p_kompaniya_id and not o.namuna;$n$, $n$where o.kompaniya_id = p_kompaniya_id;$n$),
    ('t2_mindmap_grafi', 1, $n$FROM ob_olchov WHERE id NOT IN (SELECT nm.id FROM public.t2_obyekt nm WHERE nm.namuna)),$n$, $n$FROM ob_olchov),$n$),
    ('t2_mindmap_grafi', 1, $n$(SELECT x.id FROM ob_olchov x JOIN public.t2_obyekt nm ON nm.id = x.id AND NOT nm.namuna)$n$, $n$(SELECT x.id FROM ob_olchov x)$n$),
    ('t2_mindmap_grafi', 1, $n$JOIN ob_olchov m ON m.id = o.id AND NOT o.namuna$n$, $n$JOIN ob_olchov m ON m.id = o.id$n$),
    ('t2_mindmap_grafi', 1, $n$WHERE o2.loyiha_id = l.id AND o2.holat <> 'bekor' AND NOT o2.namuna$n$, $n$WHERE o2.loyiha_id = l.id AND o2.holat <> 'bekor'$n$),
    ('t2_mindmap_grafi', 1, $n$AND o.holat <> 'bekor' AND NOT o.namuna AND o.loyiha_id IS NOT NULL$n$, $n$AND o.holat <> 'bekor' AND o.loyiha_id IS NOT NULL$n$),
    ('t2_bux_kompaniya_pnl_v1', 5, $n$and case when p_obyekt_ids is null then not o.namuna else o.id = any (p_obyekt_ids) end$n$, $n$and (p_obyekt_ids is null or o.id = any (p_obyekt_ids))$n$),
    ('t2_narx_dinamika_rahbar_v1', 4, $n$where o.kompaniya_id = p_kompaniya_id and not o.namuna$n$, $n$where o.kompaniya_id = p_kompaniya_id$n$),
    ('t2_akt_reestr_kompaniya_v1', 3, $n$where o.kompaniya_id = p_kompaniya_id and not o.namuna$n$, $n$where o.kompaniya_id = p_kompaniya_id$n$),
    ('_t2_moslash_hisob_v1', 1, $n$into v_ob from public.t2_obyekt where kompaniya_id = p_kompaniya_id and not namuna;$n$, $n$into v_ob from public.t2_obyekt where kompaniya_id = p_kompaniya_id;$n$),
    ('_t2_mutaxassis_statistika', 1, $n$and a.kim = 'actor:' || p_uid and not exists (select 1 from public.t2_obyekt nm where nm.id = a.obyekt_id and nm.namuna)$n$, $n$and a.kim = 'actor:' || p_uid$n$),
    -- Kutilayotgan ishlar, ogohlantirish va signallar
    ('_t2_kutilmoqda_asos', 5, $n$a.kompaniya_id = p_kompaniya_id and a.tur = 'f2' and a.holat = 'qoralama' and not exists (select 1 from public.t2_obyekt nm where nm.id = a.obyekt_id and nm.namuna)$n$, $n$a.kompaniya_id = p_kompaniya_id and a.tur = 'f2' and a.holat = 'qoralama'$n$),
    ('t2_signal_producer_apply', 11, $n$if p_active and not (p_entity_type = 'obyekt' and exists (select 1 from public.t2_obyekt nm where nm.id::text = p_entity_id and nm.namuna)) then$n$, $n$if p_active then$n$),
    ('_t2_narx_signal_tekshir_v1', 4, $n$if v_foiz is null or exists (select 1 from public.t2_obyekt nm where nm.id = p_obyekt_id and nm.namuna) then return 0; end if;$n$, $n$if v_foiz is null then return 0; end if;$n$),
    ('_t2_solishtiruv_yangila_ich', 2, $n$entity_id, dalil) where not exists (select 1 from public.t2_obyekt nm where nm.id = q.obyekt_id and nm.namuna) limit %s', r.sql_matn$n$, $n$entity_id, dalil) limit %s', r.sql_matn$n$),
    ('t2_kesh_raqam_nazorat_v1', 4, $n$where o.kompaniya_id = p_kompaniya_id and ((p_obyekt_id is null and not o.namuna) or o.id = p_obyekt_id)$n$, $n$where o.kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or o.id = p_obyekt_id)$n$),
    ('t2_kesh_pto_qarz_v1', 4, $n$and ((p_obyekt_id is null and not o.namuna) or o.id = p_obyekt_id)$n$, $n$and (p_obyekt_id is null or o.id = p_obyekt_id)$n$),
    ('t2_aosr_yetishmaydi_v1', 2, $n$where o.kompaniya_id = p_kompaniya_id and o.holat = 'faol' and not o.namuna and public._t2_obyekt_doira_ok($n$, $n$where o.kompaniya_id = p_kompaniya_id and o.holat = 'faol' and public._t2_obyekt_doira_ok($n$),
    ('_t2_bot_f2_kesh_v1', 1, $n$o.nom !~* '^\s*sinov' and not o.namuna$n$, $n$o.nom !~* '^\s*sinov'$n$),
    ('t2_prorab_bugun_v1', 2, $n$o.holat = 'faol' and not o.namuna and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)$n$, $n$o.holat = 'faol' and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)$n$),
    ('t2_ish_joylarim_v1', 1, $n$from public.t2_obyekt o where o.kompaniya_id = az.kid and coalesce(o.holat, '') <> 'bekor' and not o.namuna)$n$, $n$from public.t2_obyekt o where o.kompaniya_id = az.kid and coalesce(o.holat, '') <> 'bekor')$n$),
    ('t2_ish_joylarim_v1', 1, $n$join public.t2_obyekt o on o.id = x.obyekt_id and not o.namuna$n$, $n$join public.t2_obyekt o on o.id = x.obyekt_id$n$),
    ('t2_hujjat_paket_nomzod_v1', 3, $n$and case when cardinality(v_ob) = 0 then not o.namuna else o.id = any(v_ob) end$n$, $n$and (cardinality(v_ob) = 0 or o.id = any(v_ob))$n$),
    -- Narx, norma va ish tajribasi (namuna narxi haqiqiy smetaga taklif bo'lmasin)
    ('t2_narx_tajriba_v1', 3, $n$where q.tur in ('rs', 'mat', 'ob') and q.narx > 0 and q.yaratildi > now() - interval '3 years' and not exists (select 1 from public.t2_obyekt nm where nm.id = q.obyekt_id and nm.namuna)$n$, $n$where q.tur in ('rs', 'mat', 'ob') and q.narx > 0 and q.yaratildi > now() - interval '3 years'$n$),
    ('t2_narx_anomaliya_v1', 7, $n$and (q.obyekt_id = p_obyekt_id or (p_obyekt_id is null and not exists (select 1 from public.t2_obyekt nm where nm.id = q.obyekt_id and nm.namuna)))$n$, $n$and (p_obyekt_id is null or q.obyekt_id = p_obyekt_id)$n$),
    ('t2_tajriba_obyekt_qatorlar_v1', 1, $n$and o.holat = 'faol' and o.tur = 'obyekt' and not o.namuna$n$, $n$and o.holat = 'faol' and o.tur = 'obyekt'$n$),
    ('_t2_narx_nazorat_smeta_v1', 3, $n$where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor' and (not o.namuna or o.id = p_obyekt_id) order by o.nom, o.id limit 60$n$, $n$where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor' order by o.nom, o.id limit 60$n$),
    ('t2_resurs_narx_taklif_v1', 3, $n$and q.obyekt_id <> p_obyekt_id and not (q.obyekt_id = any(v_sh)) and not o.namuna$n$, $n$and q.obyekt_id <> p_obyekt_id and not (q.obyekt_id = any(v_sh))$n$),
    ('t2_resurs_qidir_v1', 4, $n$where q.kompaniya_id = v_k and q.versiya_holat = 'faol' and q.tur in ('rs', 'mat', 'ob') and q.nom is not null and (q.obyekt_id = p_obyekt_id or not exists (select 1 from public.t2_obyekt nm where nm.id = q.obyekt_id and nm.namuna))$n$, $n$where q.kompaniya_id = v_k and q.versiya_holat = 'faol' and q.tur in ('rs', 'mat', 'ob') and q.nom is not null$n$),
    ('t2_ish_turi_qidir_v1', 3, $n$where q.kompaniya_id = v_k and q.versiya_holat = 'faol' and q.tur = 'bl' and q.nom is not null and (q.obyekt_id = p_obyekt_id or not exists (select 1 from public.t2_obyekt nm where nm.id = q.obyekt_id and nm.namuna))$n$, $n$where q.kompaniya_id = v_k and q.versiya_holat = 'faol' and q.tur = 'bl' and q.nom is not null$n$),
    ('t2_agent_qidiruv_v1', 5, $n$and case when cardinality(v_ob) = 0 then not exists (select 1 from public.t2_obyekt nm where nm.id = q.obyekt_id and nm.namuna) else q.obyekt_id = any(v_ob) end$n$, $n$and (cardinality(v_ob) = 0 or q.obyekt_id = any(v_ob))$n$),
    ('_t2_yb_narx_asos', 2, $n$and (p_kompaniya_id is null or q.kompaniya_id = p_kompaniya_id) and not exists (select 1 from public.t2_obyekt nm where nm.id = q.obyekt_id and nm.namuna)$n$, $n$and (p_kompaniya_id is null or q.kompaniya_id = p_kompaniya_id)$n$),
    -- AI yordamchi va AI ishchilar
    ('t2_agent_fakt_v1', 4, $n$and holat = 'faol' and case when p_obyekt_id is null then not namuna else id = p_obyekt_id end$n$, $n$and holat = 'faol' and (p_obyekt_id is null or id = p_obyekt_id)$n$),
    ('t2_agent_fakt_v1', 4, $n$from t2_akt where kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or obyekt_id = p_obyekt_id) and (p_obyekt_id is not null or not exists (select 1 from public.t2_obyekt nm where nm.id = t2_akt.obyekt_id and nm.namuna))$n$, $n$from t2_akt where kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or obyekt_id = p_obyekt_id)$n$),
    ('t2_ai_umumiy', 1, $n$and (p_kompaniya_id is null or o.kompaniya_id = p_kompaniya_id) and not o.namuna$n$, $n$and (p_kompaniya_id is null or o.kompaniya_id = p_kompaniya_id)$n$),
    ('_t2_ai_faktlar_v1', 3, $n$where o.kompaniya_id = p_kompaniya and o.holat = 'faol' and o.tur = 'obyekt' and not o.namuna$n$, $n$where o.kompaniya_id = p_kompaniya and o.holat = 'faol' and o.tur = 'obyekt'$n$),
    ('_t2_ai_bolaklar_v1', 3, $n$and (nullif(p_kirish ->> 'obyekt_id', '') is null or a.obyekt_id = (p_kirish ->> 'obyekt_id')::bigint) and (nullif(p_kirish ->> 'obyekt_id', '') is not null or not exists (select 1 from public.t2_obyekt nm where nm.id = a.obyekt_id and nm.namuna))$n$, $n$and (nullif(p_kirish ->> 'obyekt_id', '') is null or a.obyekt_id = (p_kirish ->> 'obyekt_id')::bigint)$n$),
    ('_t2_ai_bolaklar_v1', 3, $n$where o.kompaniya_id = p_kompaniya and o.holat = 'faol' and c.yashirin and not c.akt_bor and not o.namuna$n$, $n$where o.kompaniya_id = p_kompaniya and o.holat = 'faol' and c.yashirin and not c.akt_bor$n$),
    ('_t2_ai_bolaklar_v1', 3, $n$where o.kompaniya_id = p_kompaniya and o.holat = 'faol' and q.versiya_holat = 'faol' and not o.namuna$n$, $n$where o.kompaniya_id = p_kompaniya and o.holat = 'faol' and q.versiya_holat = 'faol'$n$),
    -- Sanoqlar: obuna yuki, darvoza ro'yxati, platforma boshqaruvi
    ('_t2_obuna_yuk_olchash_v1', 1, $n$where o.kompaniya_id = p_kompaniya_id and o.holat = 'faol' and not o.namuna$n$, $n$where o.kompaniya_id = p_kompaniya_id and o.holat = 'faol'$n$),
    ('t2_dv_holat_v1', 3, $n$and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id) and not o.namuna$n$, $n$and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)$n$),
    ('t2_boshqaruv_kompaniyalar_v1', 1, $n$(select count(*) from t2_obyekt o where o.kompaniya_id = k.id and not o.namuna)$n$, $n$(select count(*) from t2_obyekt o where o.kompaniya_id = k.id)$n$),
    ('t2_boshqaruv_manba_v1', 3, $n$ob.yaratildi >= x.vaqt and not ob.namuna$n$, $n$ob.yaratildi >= x.vaqt$n$),
    ('t2_boshqaruv_umumiy_v1', 1, $n$(select count(*) from t2_obyekt where not namuna)$n$, $n$(select count(*) from t2_obyekt)$n$),
    ('t2_tizim_xaritasi_v1', 2, $n$where o.kompaniya_id = any(v_komp) and o.holat is distinct from 'bekor' and not o.namuna$n$, $n$where o.kompaniya_id = any(v_komp) and o.holat is distinct from 'bekor'$n$),
    ('t2_tizim_xaritasi_v1', 2, $n$join public.t2_obyekt o on o.id = a.obyekt_id and not o.namuna$n$, $n$join public.t2_obyekt o on o.id = a.obyekt_id$n$)
  ) z(nom, arg, eski, yangi) loop
    select count(*), max(p.oid) into v_n, v_oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nom and p.pronargs = r.arg;
    if v_n = 0 and r.nom = 't2_signal_producer_apply' then raise notice 'NAMUNA_JAMISIZ: % bu bazada yo''q (manbasi repoda yo''q, faqat prodda)', r.nom; continue; end if;
    if v_n <> 1 then raise exception 'NAMUNA_JAMISIZ: %/% bazada % ta (kutilgan 1)', r.nom, r.arg, v_n; end if;
    d := pg_get_functiondef(v_oid);
    if position(r.eski in d) = 0 and position(r.yangi in d) > 0 then continue; end if; -- allaqachon qaytarilgan
    if (length(d) - length(replace(d, r.eski, ''))) / length(r.eski) <> 1 then raise exception 'NAMUNA_JAMISIZ: %/% drift - kutilgan satr aynan 1 marta topilmadi: %', r.nom, r.arg, left(r.eski, 80); end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $mig$;

create or replace view public.t2_narx_markaz with (security_invoker = true) as
WITH obyekt_narx AS (
         SELECT n.kompaniya_id,
            n.nom_key,
            n.birlik_key,
            max(n.nom) AS nom,
            max(n.birlik) AS birlik,
            count(DISTINCT n.obyekt_id) AS obyekt_soni,
            max(n.narx) AS smeta_max,
            min(n.narx) FILTER (WHERE (n.narx > (0)::numeric)) AS smeta_min,
            jsonb_object_agg(COALESCE(o.nom, '?'::text), n.narx) AS obyektlar
           FROM (t2_narx n
             LEFT JOIN t2_obyekt o ON ((o.id = n.obyekt_id)))
          WHERE ((n.obyekt_id IS NOT NULL) AND (n.narx IS NOT NULL))
          GROUP BY n.kompaniya_id, n.nom_key, n.birlik_key
        ), registr AS (
         SELECT t2_narx.kompaniya_id,
            t2_narx.nom_key,
            t2_narx.birlik_key,
            max(t2_narx.nom) AS nom,
            max(t2_narx.birlik) AS birlik,
            max(t2_narx.kat) AS kat,
            max(t2_narx.narx) FILTER (WHERE t2_narx.belgilangan) AS belgilangan_narx,
            bool_or(t2_narx.belgilangan) AS belgilangan_mi
           FROM t2_narx
          WHERE (t2_narx.obyekt_id IS NULL)
          GROUP BY t2_narx.kompaniya_id, t2_narx.nom_key, t2_narx.birlik_key
        ), sana AS (
         SELECT DISTINCT ON (t2_narx_sana.kompaniya_id, t2_narx_sana.nom_key, t2_narx_sana.birlik_key) t2_narx_sana.kompaniya_id,
            t2_narx_sana.nom_key,
            t2_narx_sana.birlik_key,
            t2_narx_sana.narx AS sana_narx,
            t2_narx_sana.sana AS sana_kuni
           FROM t2_narx_sana
          ORDER BY t2_narx_sana.kompaniya_id, t2_narx_sana.nom_key, t2_narx_sana.birlik_key, t2_narx_sana.sana DESC, t2_narx_sana.narx DESC
        ), sana_max AS (
         SELECT t2_narx_sana.kompaniya_id,
            t2_narx_sana.nom_key,
            t2_narx_sana.birlik_key,
            max(t2_narx_sana.narx) AS sana_max_narx
           FROM t2_narx_sana
          GROUP BY t2_narx_sana.kompaniya_id, t2_narx_sana.nom_key, t2_narx_sana.birlik_key
        ), ishlatilgan AS (
         SELECT t2_qator.kompaniya_id,
            t2_qator.nom_key,
            t2_qator.birlik_key,
            count(*) AS qator_soni
           FROM t2_qator
          WHERE ((t2_qator.versiya_holat = 'faol'::text) AND (t2_qator.tur = ANY (ARRAY['rs'::text, 'mat'::text, 'ob'::text])))
          GROUP BY t2_qator.kompaniya_id, t2_qator.nom_key, t2_qator.birlik_key
        ), b AS (
         SELECT COALESCE(o.kompaniya_id, r.kompaniya_id, s.kompaniya_id) AS kompaniya_id,
            COALESCE(o.nom_key, r.nom_key, s.nom_key) AS nom_key,
            COALESCE(o.birlik_key, r.birlik_key, s.birlik_key) AS birlik_key,
            COALESCE(o.nom, r.nom) AS nom,
            COALESCE(o.birlik, r.birlik) AS birlik,
            r.kat,
            COALESCE(o.obyekt_soni, (0)::bigint) AS obyekt_soni,
            o.obyektlar,
            o.smeta_max,
            o.smeta_min,
            r.belgilangan_narx,
            COALESCE(r.belgilangan_mi, false) AS belgilangan_mi,
            sm.sana_max_narx,
            s.sana_narx AS oxirgi_sana_narx,
            s.sana_kuni AS oxirgi_sana
           FROM (((obyekt_narx o
             FULL JOIN registr r ON (((r.kompaniya_id = o.kompaniya_id) AND (r.nom_key = o.nom_key) AND (r.birlik_key = o.birlik_key))))
             FULL JOIN sana s ON (((s.kompaniya_id = COALESCE(o.kompaniya_id, r.kompaniya_id)) AND (s.nom_key = COALESCE(o.nom_key, r.nom_key)) AND (s.birlik_key = COALESCE(o.birlik_key, r.birlik_key)))))
             LEFT JOIN sana_max sm ON (((sm.kompaniya_id = s.kompaniya_id) AND (sm.nom_key = s.nom_key) AND (sm.birlik_key = s.birlik_key))))
        )
 SELECT b.kompaniya_id,
    b.nom_key,
    b.birlik_key,
    b.nom,
    b.birlik,
    b.kat,
    b.obyekt_soni,
    b.obyektlar,
    b.smeta_max,
    b.smeta_min,
    b.belgilangan_narx,
    b.belgilangan_mi,
    b.sana_max_narx,
    b.oxirgi_sana_narx,
    b.oxirgi_sana,
    COALESCE(i.qator_soni, (0)::bigint) AS qator_soni,
    GREATEST(b.belgilangan_narx, b.smeta_max, b.sana_max_narx) AS natija,
        CASE
            WHEN ((b.belgilangan_narx IS NOT NULL) AND (b.belgilangan_narx >= COALESCE(b.smeta_max, (0)::numeric)) AND (b.belgilangan_narx >= COALESCE(b.sana_max_narx, (0)::numeric))) THEN 'belgilangan'::text
            WHEN ((b.sana_max_narx IS NOT NULL) AND (b.sana_max_narx >= COALESCE(b.smeta_max, (0)::numeric))) THEN 'sana'::text
            WHEN (b.smeta_max IS NOT NULL) THEN 'smeta'::text
            ELSE NULL::text
        END AS manba,
    ((b.obyekt_soni > 1) AND (b.smeta_min > (0)::numeric) AND ((b.smeta_max / b.smeta_min) > 1.05)) AS xavf,
        CASE
            WHEN ((b.obyekt_soni > 1) AND (b.smeta_min > (0)::numeric)) THEN round((b.smeta_max / b.smeta_min), 2)
            ELSE NULL::numeric
        END AS farq_koef
   FROM (b
     LEFT JOIN ishlatilgan i ON (((i.kompaniya_id = b.kompaniya_id) AND (i.nom_key = b.nom_key) AND (i.birlik_key = b.birlik_key))))
  WHERE (b.nom IS NOT NULL);

commit;
