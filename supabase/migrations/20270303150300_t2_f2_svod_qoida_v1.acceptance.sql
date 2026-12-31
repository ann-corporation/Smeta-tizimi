-- ACCEPTANCE 20270303150300_t2_f2_svod_qoida_v1: hamma qator ok = true bo'lishi shart (faqat o'qiydi).
select 'hisob: svod bo''limi hujjat qoidasi' as nom, count(*)::int as tekshirilgan, count(*) = 1 as ok from pg_proc where oid = to_regprocedure('public._t2_summa_agg_v1(bigint[],text,bigint[],date,date,text,text,jsonb)') and position('sq.hujjat from sq' in prosrc) > 0
union all select 'tiklash: hujjat qoidasi', count(*)::int, count(*) = 1 from pg_proc where oid = to_regprocedure('public._t2_f2_muhr_yoz_v1(bigint,text,numeric,numeric,numeric,text)') and position('svod_qoida' in prosrc) > 0
union all select 'belgi triggeri yoqilgan', count(*)::int, count(*) = 1 from pg_trigger where tgrelid = 'public.t2_akt_podval'::regclass and tgname = 't2_akt_podval_svod_qoida_trg' and tgenabled = 'O'
union all select 'ichki funksiya yopiq', count(*)::int, count(*) = 1 and bool_and(not has_function_privilege('anon', oid, 'execute') and not has_function_privilege('authenticated', oid, 'execute'))
  from pg_proc where oid = to_regprocedure('public._t2_akt_podval_svod_qoida_trg_v1()')
-- Belgisi yo'q tasdiqlangan F-2 lar: eski qoidada muzlagan. Soni ma'lumot uchun, xato emas.
union all select 'eski qoidada muzlagan tasdiqlangan podvallar (soni)', count(*)::int, true from public.t2_akt_podval p join public.t2_akt a on a.id = p.akt_id where a.holat = 'tasdiqlangan' and not p.tekshiruv ? 'svod_qoida'
order by 1;
