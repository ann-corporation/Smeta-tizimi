-- ACCEPTANCE 20270303150100_t2_f2_muzlatish_v1: hamma qator ok = true bo'lishi shart (faqat o'qiydi).
with b(fn, belgi) as (values ('_t2_akt_reestr_avto_trg_v1', '_t2_akt_podval_muzlat_v1'), ('t2_akt_podval_yoz_v1', 'F2_QABUL_QILINGAN'), ('t2_akt_podval_nomzod_v1', '''muzlatildi'''), ('_t2_moslash_hisob_v1', '''muzlatildi'''), ('t2_akt_podval_hujjat_yangila_trg', '''toldirildi'''), ('_t2_nashr_manba_holat_v1', '''toldirildi'''), ('_t2_nashr_manba_holat_v2', '''toldirildi'''), ('t2_moliya_tahlil_v1', '_t2_f2_ustama_aktlar_v1'), ('t2_pul_tahlil_v1', '_t2_f2_ustama_aktlar_v1')),
p as (select b.fn, b.belgi, pr.oid, pr.prosrc from b left join pg_proc pr on pr.proname = b.fn and pr.pronamespace = 'public'::regnamespace),
yangi as (select to_regprocedure(f) as oid from unnest(array['public._t2_akt_podval_muzlat_v1(bigint,boolean)', 'public._t2_f2_ustama_aktlar_v1(bigint,jsonb,jsonb,date,date,text,boolean)', 'public._t2_f2_muzlat_toldir_v1(bigint,bigint[])', 'public._t2_f2_qabul_himoya_v1()', 'public._t2_f2_himoyada_v1(bigint)', 'public._t2_f2_qabul_muzlagan_v1()', 'public._t2_f2_foiz_farqli_v1(jsonb,jsonb)']) f),
siz as (select a.id from public.t2_akt a where a.tur = 'f2' and a.holat = 'tasdiqlangan' and a.obyekt_id is not null and a.kompaniya_id is not null
          and not exists (select 1 from public.t2_akt_podval p where p.akt_id = a.id)),
-- Egasi javobini kutayotganlar: to'ldirish ularni ataylab muzlatmagan va auditda ikkala raqami bilan aytgan.
kutadi as (select s.id from siz s where exists (select 1 from public.t2_audit_log l where l.amal_turi = 'f2_muzlatish'
          and case when l.amal_turi = 'f2_muzlatish' then l.tafsilot::jsonb->>'akt_id' = s.id::text and l.tafsilot::jsonb->>'tur' in ('reestr_farq', 'manba_kutilmoqda') end))
select 'yama: ' || fn as nom, count(oid)::int as tekshirilgan, count(oid) = 1 and bool_and(position(belgi in prosrc) > 0) as ok from p group by fn
union all select 'ichki funksiyalar bor va yopiq', count(oid)::int, count(oid) = 7 and bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute')) from yangi
union all select 'tasdiqlangan F-2 muzlagan yoki reestr farqi bilan egasini kutadi (soni)', (select count(*)::int from kutadi), (select count(*) from siz) = (select count(*) from kutadi)
union all select 'buyurtmachi qabul qilgan F-2 hammasi muzlagan', count(*)::int, count(*) = 0 from siz s where exists (select 1 from public.t2_tomon_taqdim q where q.manba_jadval = 't2_akt' and q.manba_id = s.id and q.holat = 'qabul')
union all select 'qabul himoyasi triggerlari', count(*)::int, count(*) = 3 from pg_trigger where tgname in ('t2_qator_f2_qabul_trg', 't2_svod_yaxlit_f2_qabul_trg', 't2_tomon_taqdim_f2_muzlagan_trg') and tgenabled <> 'D'
order by 1;
