-- TEKSHIRUV: hamma qatorda ok = true bo'lishi kerak.
select 'reysda kartochka ustuni' as tekshiruv, exists (select 1 from information_schema.columns
         where table_schema = 'public' and table_name = 't2_yb_bron' and column_name = 'haydovchi_karta_id') as ok
union all
select 'akkauntli haydovchi tayinlansa kartochka olinadi (trigger)', exists (select 1 from pg_trigger where tgname = 't2_yb_karta_tozala' and tgrelid = 'public.t2_yb_bron'::regclass)
union all
select 'bir reysda ikki haydovchi yo''q', not exists (select 1 from public.t2_yb_bron where haydovchi_id is not null and haydovchi_karta_id is not null)
union all
select '5 ta RPC bor va faqat service_role',
       (select count(*) from unnest(array['t2_yb_karta_tayinla_v1(bigint,uuid,jsonb)', 't2_yb_karta_qadam_v1(bigint,uuid,jsonb)', 't2_yb_karta_reys_ol_v1(bigint,jsonb)',
          't2_yb_karta_haydovchi_ol_v1(bigint,bigint)', 't2_yb_haqim_v1(bigint,jsonb)']) f
         where to_regprocedure('public.' || f) is not null
           and has_function_privilege('service_role', to_regprocedure('public.' || f), 'execute')
           and not has_function_privilege('authenticated', to_regprocedure('public.' || f), 'execute')
           and not has_function_privilege('anon', to_regprocedure('public.' || f), 'execute')) = 5
union all
select 'RPC lar security definer va search_path bilan', (select count(*) from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef and p.proconfig is not null
       and p.proname in ('t2_yb_karta_tayinla_v1', 't2_yb_karta_qadam_v1', 't2_yb_karta_reys_ol_v1', 't2_yb_karta_haydovchi_ol_v1', 't2_yb_haqim_v1')) = 5
union all
select 'bir kompaniyada bitta firma profili (qo''riqchi trigger)', (select count(*) from pg_trigger where tgrelid = 'public.t2_yb_tashuvchi'::regclass and tgname in ('t2_yb_profil_qoriq_ins', 't2_yb_profil_qoriq_upd')) = 2
union all
select 'a''zolik to''xtaganda profil topshiriladi', (select count(*) from pg_trigger where tgrelid = 'public.t2_azolik'::regclass and tgname in ('t2_yb_azolik_upd', 't2_yb_azolik_del')) = 2
union all
select 'kartali reysda haydovchi nusxasi bor', not exists (select 1 from public.t2_yb_bron where haydovchi_karta_id is not null and karta_ism is null)
union all
select 'firma profili faqat ruxsat bilan', pg_get_functiondef('public._t2_yb_tashuvchi_ruxsat(public.t2_yb_tashuvchi,bigint)'::regprocedure) like '%p_t.tur = ''yakka''%'
union all
select 'profil hozirgi huquq bo''yicha tanlanadi (11 ta yamoq)', (select count(*) from unnest(array['t2_yb_tashuvchi_ol_v1(bigint,text,jsonb)', 't2_yb_p1_reys_v1(bigint)', 't2_yb_p1_yaqin_v1(bigint,jsonb)',
          't2_yb_p2_qabul_v1(bigint,uuid,jsonb)', 't2_yb_p3_menga_taklif_v1(bigint)', 't2_yb_p5_takliflarim_v1(bigint)', 't2_yb_p5_taklif_javob_v1(bigint,uuid,jsonb)',
          't2_yb_p5_baho_ol_v1(bigint)', 't2_yb_p5_yuk_egalari_v1(bigint,jsonb)', 't2_yb_narx_belgi_v1(bigint,jsonb)', 't2_yb_tashuvchi_saqla_v1(bigint,uuid,jsonb)']) f
         where pg_get_functiondef(to_regprocedure('public.' || f)) ~ '_t2_yb_(tashuvchi_ozim|profil_topshir)') = 11;
