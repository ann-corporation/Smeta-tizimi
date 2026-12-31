-- 20270303111000 - NAMUNA OBYEKT KOMPANIYANING HAQIQIY JAMLARIGA KIRMAYDI (mustaqil ko'rik topilmasi, tekshiruv/02-05-1356-1355.md, 2-band).
-- MUAMMO: 20270303110000 dan keyin namunaning smetasi 491,6 mln va F-2 qoralamasi 113,8 mln bo'ldi. t2_obyekt.namuna belgisini faqat rahbar paneli, pul va moliya tahlili
--   (20270215110000) hisobga olardi; qolgan kompaniya hisobotlari uydirma summani, sanoqni, ogohlantirishni va narxni haqiqiysiga qo'shardi.
-- YECHIM (yangi hisob formulasi yo'q, faqat «namuna emas» sharti; obyekt aniq tanlansa namunaning o'zi avvalgidek ochiladi):
--   1) 52 ta aniq satr 39 ta funksiyada JONLI ta'rif ichida almashtiriladi (20270215110000 usuli): langar aynan 1 marta topilmasa - EXCEPTION, hech narsa o'zgarmaydi.
--      Imzo, egasi, grant, atribut va qolgan tana o'zgarmaydi. Qayta qo'llash xavfsiz. Boshqa migratsiyaning shu funksiyadagi boshqa satriga tegilmaydi.
--   2) t2_obyekt_jami oxiriga `namuna` ustuni qo'shiladi: ro'yxat namunani ko'rsatadi, jamlagan sahifa esa uni tashlab ketadi. t2_narx_markaz namuna narxi va qatorini sanamaydi.
--   3) Namuna F-2 si yuborilmaydi va tasdiqlanmaydi (trigger, barcha yo'l uchun bitta nuqta): tasdiqlangan F-2 bilan ishlaydigan hisobotlar (qarz, daromad, Forma-3, KPI) shu bilan yopiladi.
-- O'zgaradigan funksiyalar: _t2_ai_bolaklar_v1, _t2_ai_faktlar_v1, _t2_bot_f2_kesh_v1, _t2_kutilmoqda_asos, _t2_moslash_hisob_v1, _t2_mutaxassis_statistika, _t2_narx_nazorat_smeta_v1, _t2_narx_signal_tekshir_v1, _t2_obuna_yuk_olchash_v1, _t2_solishtiruv_yangila_ich, _t2_yb_narx_asos, t2_agent_fakt_v1, t2_agent_qidiruv_v1, t2_ai_umumiy, t2_akt_reestr_kompaniya_v1, t2_aosr_yetishmaydi_v1, t2_boshqaruv_kompaniyalar_v1, t2_boshqaruv_manba_v1, t2_boshqaruv_umumiy_v1, t2_boss_dashboard_v1, t2_boss_decision_v1, t2_bux_kompaniya_pnl_v1, t2_dv_holat_v1, t2_hujjat_paket_nomzod_v1, t2_ish_joylarim_v1, t2_ish_turi_qidir_v1, t2_kesh_pto_qarz_v1, t2_kesh_raqam_nazorat_v1, t2_mindmap_grafi, t2_narx_anomaliya_v1, t2_narx_dinamika_rahbar_v1, t2_narx_tajriba_v1, t2_prorab_bugun_v1, t2_rahbar_pult_v1, t2_resurs_narx_taklif_v1, t2_resurs_qidir_v1, t2_signal_producer_apply, t2_tajriba_obyekt_qatorlar_v1, t2_tizim_xaritasi_v1.
-- Domen: loyiha (namuna obyekt). Ma'lumot yozilmaydi. Applied: YO'Q (L0 qo'llaydi: 20270303110000 dan keyin; avval zaxira, keyin acceptance).
-- versiya: t2_qator o'quvchisi faqat versiya_holat='faol' (mavjud shartlar o'zgarmaydi).
begin;
set local lock_timeout = '3s';

do $pre$ begin
  if not exists (select 1 from pg_attribute where attrelid = 'public.t2_obyekt'::regclass and attname = 'namuna' and attnotnull and not attisdropped) then
    raise exception 'NAMUNA_JAMISIZ: t2_obyekt.namuna yo''q (20270212004960 kerak)';
  end if;
end $pre$;

do $mig$
declare r record; d text; v_n integer; v_oid oid;
begin
  for r in select * from (values
    -- Rahbar, pul va kompaniya jamlari
    ('t2_boss_decision_v1', 2, $n$from public.t2_obyekt where kompaniya_id=k.id and holat='faol'$n$, $n$from public.t2_obyekt where kompaniya_id=k.id and holat='faol' and not namuna$n$),
    ('t2_boss_decision_v1', 2, $n$where o.kompaniya_id=p_kompaniya_id and o.holat='faol'$n$, $n$where o.kompaniya_id=p_kompaniya_id and o.holat='faol' and not o.namuna$n$),
    ('t2_boss_dashboard_v1', 2, $n$o.kompaniya_id=k.id and o.holat='faol'$n$, $n$o.kompaniya_id=k.id and o.holat='faol' and not o.namuna$n$),
    ('t2_boss_dashboard_v1', 2, $n$where a.kompaniya_id=p_kompaniya_id and a.tur='f2' and a.holat<>'bekor'$n$, $n$where a.kompaniya_id=p_kompaniya_id and a.tur='f2' and a.holat<>'bekor' and not exists (select 1 from public.t2_obyekt nm where nm.id = a.obyekt_id and nm.namuna)$n$),
    ('t2_boss_dashboard_v1', 2, $n$where oj.kompaniya_id=p_kompaniya_id and oj.loyiha_id=lr.id$n$, $n$where oj.kompaniya_id=p_kompaniya_id and oj.loyiha_id=lr.id and not exists (select 1 from public.t2_obyekt nm where nm.id = oj.id and nm.namuna)$n$),
    ('t2_rahbar_pult_v1', 2, $n$from public.t2_akt a where a.kompaniya_id = p_kompaniya_id and a.tur = 'f2';$n$, $n$from public.t2_akt a where a.kompaniya_id = p_kompaniya_id and a.tur = 'f2' and not exists (select 1 from public.t2_obyekt nm where nm.id = a.obyekt_id and nm.namuna);$n$),
    ('t2_rahbar_pult_v1', 2, $n$where o.kompaniya_id = p_kompaniya_id;$n$, $n$where o.kompaniya_id = p_kompaniya_id and not o.namuna;$n$),
    ('t2_mindmap_grafi', 1, $n$FROM ob_olchov),$n$, $n$FROM ob_olchov WHERE id NOT IN (SELECT nm.id FROM public.t2_obyekt nm WHERE nm.namuna)),$n$),
    ('t2_mindmap_grafi', 1, $n$(SELECT x.id FROM ob_olchov x)$n$, $n$(SELECT x.id FROM ob_olchov x JOIN public.t2_obyekt nm ON nm.id = x.id AND NOT nm.namuna)$n$),
    ('t2_mindmap_grafi', 1, $n$JOIN ob_olchov m ON m.id = o.id$n$, $n$JOIN ob_olchov m ON m.id = o.id AND NOT o.namuna$n$),
    ('t2_mindmap_grafi', 1, $n$WHERE o2.loyiha_id = l.id AND o2.holat <> 'bekor'$n$, $n$WHERE o2.loyiha_id = l.id AND o2.holat <> 'bekor' AND NOT o2.namuna$n$),
    ('t2_mindmap_grafi', 1, $n$AND o.holat <> 'bekor' AND o.loyiha_id IS NOT NULL$n$, $n$AND o.holat <> 'bekor' AND NOT o.namuna AND o.loyiha_id IS NOT NULL$n$),
    ('t2_bux_kompaniya_pnl_v1', 5, $n$and (p_obyekt_ids is null or o.id = any (p_obyekt_ids))$n$, $n$and case when p_obyekt_ids is null then not o.namuna else o.id = any (p_obyekt_ids) end$n$),
    ('t2_narx_dinamika_rahbar_v1', 4, $n$where o.kompaniya_id = p_kompaniya_id$n$, $n$where o.kompaniya_id = p_kompaniya_id and not o.namuna$n$),
    ('t2_akt_reestr_kompaniya_v1', 3, $n$where o.kompaniya_id = p_kompaniya_id$n$, $n$where o.kompaniya_id = p_kompaniya_id and not o.namuna$n$),
    ('_t2_moslash_hisob_v1', 1, $n$into v_ob from public.t2_obyekt where kompaniya_id = p_kompaniya_id;$n$, $n$into v_ob from public.t2_obyekt where kompaniya_id = p_kompaniya_id and not namuna;$n$),
    ('_t2_mutaxassis_statistika', 1, $n$and a.kim = 'actor:' || p_uid$n$, $n$and a.kim = 'actor:' || p_uid and not exists (select 1 from public.t2_obyekt nm where nm.id = a.obyekt_id and nm.namuna)$n$),
    -- Kutilayotgan ishlar, ogohlantirish va signallar
    ('_t2_kutilmoqda_asos', 5, $n$a.kompaniya_id = p_kompaniya_id and a.tur = 'f2' and a.holat = 'qoralama'$n$, $n$a.kompaniya_id = p_kompaniya_id and a.tur = 'f2' and a.holat = 'qoralama' and not exists (select 1 from public.t2_obyekt nm where nm.id = a.obyekt_id and nm.namuna)$n$),
    ('t2_signal_producer_apply', 11, $n$if p_active then$n$, $n$if p_active and not (p_entity_type = 'obyekt' and exists (select 1 from public.t2_obyekt nm where nm.id::text = p_entity_id and nm.namuna)) then$n$),
    ('_t2_narx_signal_tekshir_v1', 4, $n$if v_foiz is null then return 0; end if;$n$, $n$if v_foiz is null or exists (select 1 from public.t2_obyekt nm where nm.id = p_obyekt_id and nm.namuna) then return 0; end if;$n$),
    ('_t2_solishtiruv_yangila_ich', 2, $n$entity_id, dalil) limit %s', r.sql_matn$n$, $n$entity_id, dalil) where not exists (select 1 from public.t2_obyekt nm where nm.id = q.obyekt_id and nm.namuna) limit %s', r.sql_matn$n$),
    ('t2_kesh_raqam_nazorat_v1', 4, $n$where o.kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or o.id = p_obyekt_id)$n$, $n$where o.kompaniya_id = p_kompaniya_id and ((p_obyekt_id is null and not o.namuna) or o.id = p_obyekt_id)$n$),
    ('t2_kesh_pto_qarz_v1', 4, $n$and (p_obyekt_id is null or o.id = p_obyekt_id)$n$, $n$and ((p_obyekt_id is null and not o.namuna) or o.id = p_obyekt_id)$n$),
    ('t2_aosr_yetishmaydi_v1', 2, $n$where o.kompaniya_id = p_kompaniya_id and o.holat = 'faol' and public._t2_obyekt_doira_ok($n$, $n$where o.kompaniya_id = p_kompaniya_id and o.holat = 'faol' and not o.namuna and public._t2_obyekt_doira_ok($n$),
    ('_t2_bot_f2_kesh_v1', 1, $n$o.nom !~* '^\s*sinov'$n$, $n$o.nom !~* '^\s*sinov' and not o.namuna$n$),
    ('t2_prorab_bugun_v1', 2, $n$o.holat = 'faol' and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)$n$, $n$o.holat = 'faol' and not o.namuna and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)$n$),
    ('t2_ish_joylarim_v1', 1, $n$from public.t2_obyekt o where o.kompaniya_id = az.kid and coalesce(o.holat, '') <> 'bekor')$n$, $n$from public.t2_obyekt o where o.kompaniya_id = az.kid and coalesce(o.holat, '') <> 'bekor' and not o.namuna)$n$),
    ('t2_ish_joylarim_v1', 1, $n$join public.t2_obyekt o on o.id = x.obyekt_id$n$, $n$join public.t2_obyekt o on o.id = x.obyekt_id and not o.namuna$n$),
    ('t2_hujjat_paket_nomzod_v1', 3, $n$and (cardinality(v_ob) = 0 or o.id = any(v_ob))$n$, $n$and case when cardinality(v_ob) = 0 then not o.namuna else o.id = any(v_ob) end$n$),
    -- Narx, norma va ish tajribasi (namuna narxi haqiqiy smetaga taklif bo'lmasin)
    ('t2_narx_tajriba_v1', 3, $n$where q.tur in ('rs', 'mat', 'ob') and q.narx > 0 and q.yaratildi > now() - interval '3 years'$n$, $n$where q.tur in ('rs', 'mat', 'ob') and q.narx > 0 and q.yaratildi > now() - interval '3 years' and not exists (select 1 from public.t2_obyekt nm where nm.id = q.obyekt_id and nm.namuna)$n$),
    ('t2_narx_anomaliya_v1', 7, $n$and (p_obyekt_id is null or q.obyekt_id = p_obyekt_id)$n$, $n$and (q.obyekt_id = p_obyekt_id or (p_obyekt_id is null and not exists (select 1 from public.t2_obyekt nm where nm.id = q.obyekt_id and nm.namuna)))$n$),
    ('t2_tajriba_obyekt_qatorlar_v1', 1, $n$and o.holat = 'faol' and o.tur = 'obyekt'$n$, $n$and o.holat = 'faol' and o.tur = 'obyekt' and not o.namuna$n$),
    ('_t2_narx_nazorat_smeta_v1', 3, $n$where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor' order by o.nom, o.id limit 60$n$, $n$where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor' and (not o.namuna or o.id = p_obyekt_id) order by o.nom, o.id limit 60$n$),
    ('t2_resurs_narx_taklif_v1', 3, $n$and q.obyekt_id <> p_obyekt_id and not (q.obyekt_id = any(v_sh))$n$, $n$and q.obyekt_id <> p_obyekt_id and not (q.obyekt_id = any(v_sh)) and not o.namuna$n$),
    ('t2_resurs_qidir_v1', 4, $n$where q.kompaniya_id = v_k and q.versiya_holat = 'faol' and q.tur in ('rs', 'mat', 'ob') and q.nom is not null$n$, $n$where q.kompaniya_id = v_k and q.versiya_holat = 'faol' and q.tur in ('rs', 'mat', 'ob') and q.nom is not null and (q.obyekt_id = p_obyekt_id or not exists (select 1 from public.t2_obyekt nm where nm.id = q.obyekt_id and nm.namuna))$n$),
    ('t2_ish_turi_qidir_v1', 3, $n$where q.kompaniya_id = v_k and q.versiya_holat = 'faol' and q.tur = 'bl' and q.nom is not null$n$, $n$where q.kompaniya_id = v_k and q.versiya_holat = 'faol' and q.tur = 'bl' and q.nom is not null and (q.obyekt_id = p_obyekt_id or not exists (select 1 from public.t2_obyekt nm where nm.id = q.obyekt_id and nm.namuna))$n$),
    ('t2_agent_qidiruv_v1', 5, $n$and (cardinality(v_ob) = 0 or q.obyekt_id = any(v_ob))$n$, $n$and case when cardinality(v_ob) = 0 then not exists (select 1 from public.t2_obyekt nm where nm.id = q.obyekt_id and nm.namuna) else q.obyekt_id = any(v_ob) end$n$),
    ('_t2_yb_narx_asos', 2, $n$and (p_kompaniya_id is null or q.kompaniya_id = p_kompaniya_id)$n$, $n$and (p_kompaniya_id is null or q.kompaniya_id = p_kompaniya_id) and not exists (select 1 from public.t2_obyekt nm where nm.id = q.obyekt_id and nm.namuna)$n$),
    -- AI yordamchi va AI ishchilar
    ('t2_agent_fakt_v1', 4, $n$and holat = 'faol' and (p_obyekt_id is null or id = p_obyekt_id)$n$, $n$and holat = 'faol' and case when p_obyekt_id is null then not namuna else id = p_obyekt_id end$n$),
    ('t2_agent_fakt_v1', 4, $n$from t2_akt where kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or obyekt_id = p_obyekt_id)$n$, $n$from t2_akt where kompaniya_id = p_kompaniya_id and (p_obyekt_id is null or obyekt_id = p_obyekt_id) and (p_obyekt_id is not null or not exists (select 1 from public.t2_obyekt nm where nm.id = t2_akt.obyekt_id and nm.namuna))$n$),
    ('t2_ai_umumiy', 1, $n$and (p_kompaniya_id is null or o.kompaniya_id = p_kompaniya_id)$n$, $n$and (p_kompaniya_id is null or o.kompaniya_id = p_kompaniya_id) and not o.namuna$n$),
    ('_t2_ai_faktlar_v1', 3, $n$where o.kompaniya_id = p_kompaniya and o.holat = 'faol' and o.tur = 'obyekt'$n$, $n$where o.kompaniya_id = p_kompaniya and o.holat = 'faol' and o.tur = 'obyekt' and not o.namuna$n$),
    ('_t2_ai_bolaklar_v1', 3, $n$and (nullif(p_kirish ->> 'obyekt_id', '') is null or a.obyekt_id = (p_kirish ->> 'obyekt_id')::bigint)$n$, $n$and (nullif(p_kirish ->> 'obyekt_id', '') is null or a.obyekt_id = (p_kirish ->> 'obyekt_id')::bigint) and (nullif(p_kirish ->> 'obyekt_id', '') is not null or not exists (select 1 from public.t2_obyekt nm where nm.id = a.obyekt_id and nm.namuna))$n$),
    ('_t2_ai_bolaklar_v1', 3, $n$where o.kompaniya_id = p_kompaniya and o.holat = 'faol' and c.yashirin and not c.akt_bor$n$, $n$where o.kompaniya_id = p_kompaniya and o.holat = 'faol' and c.yashirin and not c.akt_bor and not o.namuna$n$),
    ('_t2_ai_bolaklar_v1', 3, $n$where o.kompaniya_id = p_kompaniya and o.holat = 'faol' and q.versiya_holat = 'faol'$n$, $n$where o.kompaniya_id = p_kompaniya and o.holat = 'faol' and q.versiya_holat = 'faol' and not o.namuna$n$),
    -- Sanoqlar: obuna yuki, darvoza ro'yxati, platforma boshqaruvi
    ('_t2_obuna_yuk_olchash_v1', 1, $n$where o.kompaniya_id = p_kompaniya_id and o.holat = 'faol'$n$, $n$where o.kompaniya_id = p_kompaniya_id and o.holat = 'faol' and not o.namuna$n$),
    ('t2_dv_holat_v1', 3, $n$and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)$n$, $n$and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id) and not o.namuna$n$),
    ('t2_boshqaruv_kompaniyalar_v1', 1, $n$(select count(*) from t2_obyekt o where o.kompaniya_id = k.id)$n$, $n$(select count(*) from t2_obyekt o where o.kompaniya_id = k.id and not o.namuna)$n$),
    ('t2_boshqaruv_manba_v1', 3, $n$ob.yaratildi >= x.vaqt$n$, $n$ob.yaratildi >= x.vaqt and not ob.namuna$n$),
    ('t2_boshqaruv_umumiy_v1', 1, $n$(select count(*) from t2_obyekt)$n$, $n$(select count(*) from t2_obyekt where not namuna)$n$),
    ('t2_tizim_xaritasi_v1', 2, $n$where o.kompaniya_id = any(v_komp) and o.holat is distinct from 'bekor'$n$, $n$where o.kompaniya_id = any(v_komp) and o.holat is distinct from 'bekor' and not o.namuna$n$),
    ('t2_tizim_xaritasi_v1', 2, $n$join public.t2_obyekt o on o.id = a.obyekt_id$n$, $n$join public.t2_obyekt o on o.id = a.obyekt_id and not o.namuna$n$)
  ) z(nom, arg, eski, yangi) loop
    select count(*), max(p.oid) into v_n, v_oid from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname = r.nom and p.pronargs = r.arg;
    if v_n = 0 and r.nom = 't2_signal_producer_apply' then raise notice 'NAMUNA_JAMISIZ: % bu bazada yo''q (manbasi repoda yo''q, faqat prodda)', r.nom; continue; end if;
    if v_n <> 1 then raise exception 'NAMUNA_JAMISIZ: %/% bazada % ta (kutilgan 1)', r.nom, r.arg, v_n; end if;
    d := pg_get_functiondef(v_oid);
    if position(r.yangi in d) > 0 then continue; end if; -- allaqachon yamalgan
    if (length(d) - length(replace(d, r.eski, ''))) / length(r.eski) <> 1 then raise exception 'NAMUNA_JAMISIZ: %/% drift - kutilgan satr aynan 1 marta topilmadi: %', r.nom, r.arg, left(r.eski, 80); end if;
    execute replace(d, r.eski, r.yangi);
  end loop;
end $mig$;

-- Ko'rinishlar: jonli ta'rifdan, faqat bitta ustun / bitta shart qo'shiladi (reloptions - security_invoker - saqlanadi).
do $kor$
declare d text; o text; a text; b text;
begin
  d := pg_get_viewdef('public.t2_obyekt_jami'::regclass);
  if d !~ '\mnamuna\M' then
    a := '    o.loyiha_id' || chr(10) || '   FROM'; b := '    o.loyiha_id,' || chr(10) || '    o.namuna' || chr(10) || '   FROM';
    if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'NAMUNA_JAMISIZ: t2_obyekt_jami drift'; end if;
    select array_to_string(c.reloptions, ', ') into o from pg_class c where c.oid = 'public.t2_obyekt_jami'::regclass;
    execute format('create or replace view public.%I%s as %s', 't2_obyekt_jami', coalesce(' with (' || o || ')', ''), replace(d, a, b));
  end if;

  d := pg_get_viewdef('public.t2_narx_markaz'::regclass);
  if d !~ '\mnamuna\M' then
    a := 'WHERE ((n.obyekt_id IS NOT NULL) AND (n.narx IS NOT NULL))';
    if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'NAMUNA_JAMISIZ: t2_narx_markaz drift (narx)'; end if;
    d := replace(d, a, a || ' AND NOT COALESCE(o.namuna, false)');
    a := 'WHERE ((t2_qator.versiya_holat = ''faol''::text) AND (t2_qator.tur = ANY (ARRAY[''rs''::text, ''mat''::text, ''ob''::text])))';
    if (length(d) - length(replace(d, a, ''))) / length(a) <> 1 then raise exception 'NAMUNA_JAMISIZ: t2_narx_markaz drift (qator)'; end if;
    d := replace(d, a, a || ' AND NOT EXISTS (SELECT 1 FROM public.t2_obyekt nm WHERE nm.id = t2_qator.obyekt_id AND nm.namuna)');
    select array_to_string(c.reloptions, ', ') into o from pg_class c where c.oid = 'public.t2_narx_markaz'::regclass;
    execute format('create or replace view public.%I%s as %s', 't2_narx_markaz', coalesce(' with (' || o || ')', ''), d);
  end if;
end $kor$;

-- Namuna F-2 si faqat qoralama: yuborish/tekshirish/tasdiqlash hamma yo'lda (tugma, bot, import, assistent) shu yerda to'xtaydi. Bekor qilish va o'chirish ochiq.
-- Nomi t2_akt_lifecycle_projection_guard dan keyin keladi (alifbo): holat va lifecycle_status shu paytda moslashgan bo'ladi.
create or replace function public._t2_akt_namuna_guard_v1() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  if exists (select 1 from public.t2_obyekt o where o.id = new.obyekt_id and o.namuna)
     and (tg_op = 'INSERT' or new.holat is distinct from old.holat or new.lifecycle_status is distinct from old.lifecycle_status or new.obyekt_id is distinct from old.obyekt_id) then
    raise exception 'NAMUNA_AKT: Bu namuna obyektning F-2 si: uni ko''rish va tahrirlash mumkin, lekin yuborilmaydi va tasdiqlanmaydi. Haqiqiy F-2 uchun o''z smetangizni yuklang.' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function public._t2_akt_namuna_guard_v1() from public, anon, authenticated;
drop trigger if exists t2_akt_namuna_guard on public.t2_akt;
create trigger t2_akt_namuna_guard before insert or update on public.t2_akt
  for each row when (new.tur = 'f2' and (new.holat = 'tasdiqlangan' or new.lifecycle_status in ('submitted', 'checked', 'approved')))
  execute function public._t2_akt_namuna_guard_v1();

commit;
