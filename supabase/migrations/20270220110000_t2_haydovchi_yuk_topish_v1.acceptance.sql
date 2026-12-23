-- Acceptance: 20270220110000_t2_haydovchi_yuk_topish_v1 (faqat SELECT; hamma qator true bo'lishi kerak)
select 'RPC lar bor' as tekshiruv, to_regprocedure('public.t2_yb_p5_yuk_egalari_v1(bigint,jsonb)') is not null
  and to_regprocedure('public.t2_yb_p5_takliflarim_v1(bigint)') is not null and to_regprocedure('public.t2_yb_p5_taklif_javob_v1(bigint,uuid,jsonb)') is not null as ok
union all select 'faqat service_role',
  has_function_privilege('service_role', 'public.t2_yb_p5_yuk_egalari_v1(bigint,jsonb)', 'execute')
  and has_function_privilege('service_role', 'public.t2_yb_p5_takliflarim_v1(bigint)', 'execute')
  and has_function_privilege('service_role', 'public.t2_yb_p5_taklif_javob_v1(bigint,uuid,jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.t2_yb_p5_yuk_egalari_v1(bigint,jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_yb_p5_yuk_egalari_v1(bigint,jsonb)', 'execute')
  and not has_function_privilege('anon', 'public.t2_yb_p5_takliflarim_v1(bigint)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_yb_p5_takliflarim_v1(bigint)', 'execute')
  and not has_function_privilege('anon', 'public.t2_yb_p5_taklif_javob_v1(bigint,uuid,jsonb)', 'execute')
  and not has_function_privilege('authenticated', 'public.t2_yb_p5_taklif_javob_v1(bigint,uuid,jsonb)', 'execute')
union all select 'security definer, search_path qotgan', (select bool_and(prosecdef and proconfig::text like '%search_path=public, pg_temp%') and count(*) = 7 from pg_proc where proname like 't2\_yb\_p5\_%')
union all select 'narxi bor yozuvchi funksiya o''zgarmagan', to_regprocedure('public.t2_yb_taklif_ber_v1(bigint,uuid,jsonb)') is not null
  and to_regprocedure('public.t2_yb_p2_qabul_v1(bigint,uuid,jsonb)') is not null
union all select 'baho funksiyalari faqat service_role', (select bool_and(has_function_privilege('service_role', p.oid, 'execute') and not has_function_privilege('anon', p.oid, 'execute')
  and not has_function_privilege('authenticated', p.oid, 'execute')) and count(*) = 11 from pg_proc p where p.proname like 't2\_yb\_p5\_baho%' or p.proname in
  ('_t2_yb_baho_ochiqmi', '_t2_yb_baho_sababi', '_t2_yb_reys_tugadi', '_t2_yb_baho_tomon', '_t2_yb_reyting_hisobla', '_t2_yb_sabab_jami', '_t2_yb_baho_yoz'))
union all select 'baho ustunlari bor', (select count(*) = 8 from information_schema.columns where table_schema = 'public' and table_name = 't2_yb_baho'
  and column_name in ('sabablar', 'kimga_id', 'kimga_kompaniya_id', 'ochilish_vaqt', 'tahrir_vaqt', 'bekor_vaqt', 'bekor_kim', 'bekor_sabab'))
union all select 'eski baholar odamga bog''langan', not exists (select 1 from public.t2_yb_baho where kimga_id is null);
