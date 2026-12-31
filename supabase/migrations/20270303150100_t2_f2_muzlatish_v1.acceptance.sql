-- ACCEPTANCE 20270303150100_t2_f2_muzlatish_v1: hamma qator ok = true bo'lishi shart (faqat o'qiydi).
with b(fn, belgi) as (values ('_t2_akt_reestr_avto_trg_v1', '_t2_akt_podval_muzlat_v1'), ('t2_akt_podval_yoz_v1', 'F2_QABUL_QILINGAN'), ('t2_akt_podval_nomzod_v1', '''muzlatildi'''), ('_t2_moslash_hisob_v1', '''muzlatildi'''), ('t2_akt_podval_hujjat_yangila_trg', '''toldirildi'''), ('_t2_nashr_manba_holat_v1', '''toldirildi'''), ('_t2_nashr_manba_holat_v2', '''toldirildi'''), ('t2_moliya_tahlil_v1', '_t2_f2_ustama_aktlar_v1'), ('t2_pul_tahlil_v1', '_t2_f2_ustama_aktlar_v1')),
p as (select b.fn, b.belgi, pr.oid, pr.prosrc from b left join pg_proc pr on pr.proname = b.fn and pr.pronamespace = 'public'::regnamespace),
yangi as (select to_regprocedure(f) as oid from unnest(array['public._t2_akt_podval_muzlat_v1(bigint,boolean)', 'public._t2_f2_ustama_aktlar_v1(bigint,jsonb,jsonb,date,date,text,boolean)', 'public._t2_f2_muzlat_toldir_v1(bigint)', 'public._t2_f2_qabul_himoya_v1()']) f),
siz as (select a.id from public.t2_akt a where a.tur = 'f2' and a.holat = 'tasdiqlangan' and a.obyekt_id is not null and a.kompaniya_id is not null
          and not exists (select 1 from public.t2_akt_podval p where p.akt_id = a.id))
select 'yama: ' || fn as nom, count(oid)::int as tekshirilgan, count(oid) = 1 and bool_and(position(belgi in prosrc) > 0) as ok from p group by fn
union all select 'ichki funksiyalar bor va yopiq', count(oid)::int, count(oid) = 4 and bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute')) from yangi
union all select 'tasdiqlangan F-2 hammasi muzlagan', (select count(*)::int from siz), not exists (select 1 from siz)
union all select 'qabul himoyasi triggerlari', count(*)::int, count(*) = 2 from pg_trigger where tgname in ('t2_qator_f2_qabul_trg', 't2_svod_yaxlit_f2_qabul_trg') and tgenabled <> 'D'
order by 1;
