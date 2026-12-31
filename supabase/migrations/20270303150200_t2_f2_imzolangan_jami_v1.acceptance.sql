-- ACCEPTANCE 20270303150200_t2_f2_imzolangan_jami_v1: hamma qator ok = true bo'lishi shart (faqat o'qiydi).
with b(fn, belgi) as (values ('public._t2_summa_paket_v1(bigint[],text,bigint[],date,date,jsonb)', '_t2_f2_imzo_v1'), ('public._t2_f2_ustama_aktlar_v1(bigint,jsonb,jsonb,date,date,text,boolean)', '_t2_f2_imzo_farq_v1'), ('public._t2_akt_podval_muzlat_v1(bigint,boolean)', '_t2_f2_storno_muhr_v1'), ('public._t2_f2_himoya_tosiq_v1(bigint,boolean)', '_t2_f2_qaytim_toliq_v1')),
p as (select b.fn, b.belgi, pr.oid, pr.prosrc from b left join pg_proc pr on pr.oid = to_regprocedure(b.fn)),
yangi as (select to_regprocedure(f) as oid from unnest(array['public._t2_f2_imzo_v1(jsonb,jsonb,smallint,numeric,numeric,numeric)', 'public._t2_f2_imzo_farq_v1(bigint,jsonb,date,date,text,boolean)', 'public._t2_f2_blok_paket_v1(bigint,text)', 'public._t2_f2_qaytim_toliq_v1(bigint,bigint,text)', 'public._t2_f2_muhr_yoz_v1(bigint,text,numeric,numeric,numeric,text)', 'public._t2_f2_storno_muhr_v1(bigint,bigint,text)', 'public._t2_f2_imzo_tikla_v1(bigint[],boolean,jsonb)']) f),
m as (select p.akt_id, p.hujjat_vsego, (select (x.paket->>'qqs_bilan')::numeric from public._t2_summa_paket_v1(array[a.obyekt_id], 'aktlar', array[a.id]) x) as hozir
        from public.t2_akt_podval p join public.t2_akt a on a.id = p.akt_id where p.tekshiruv ? 'imzo' and p.blok = '' and a.holat = 'tasdiqlangan'
          and not exists (select 1 from public.t2_akt_podval y where y.akt_id = p.akt_id and y.blok <> ''))
select 'yama: ' || fn as nom, count(oid)::int as tekshirilgan, count(oid) = 1 and bool_and(position(belgi in prosrc) > 0) as ok from p group by fn
union all select 'izoh funksiyasi', count(*)::int, count(*) = 1 from pg_proc where pronamespace = 'public'::regnamespace and proname = 't2_raqam_hisob_izoh_v1' and position('imzolangan hujjatdan olingan' in prosrc) > 0
union all select 'ichki funksiyalar bor va yopiq', count(oid)::int, count(oid) = 7 and bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute')) from yangi
union all select 'imzolangan F-2 lar imzolangan summasini ko''rsatadi (soni)', count(*)::int, coalesce(bool_and(hozir = hujjat_vsego), true) from m
order by 1;
