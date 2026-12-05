-- Acceptance (BEGIN..ROLLBACK, prodga ta'sir qilmaydi): jadval, RLS, grant, funksiyalar, trigger; signal sukut bo'yicha O'CHIQ.
begin;
do $$ begin
  if to_regclass('public.t2_narx_signal_sozlama') is null then raise exception 'ACC1: sozlama jadvali yoq'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_narx_signal_sozlama'::regclass) then raise exception 'ACC2: RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_narx_signal_sozlama', 'select') or has_table_privilege('authenticated', 'public.t2_narx_signal_sozlama', 'select')
     or has_table_privilege('service_role', 'public.t2_narx_signal_sozlama', 'insert') then raise exception 'ACC3: sozlama huquqi noto''g''ri'; end if;
  if (select count(*) from public.t2_narx_signal_sozlama where katta_sakrash_foiz is not null) <> 0 then raise exception 'ACC4: boshlang''ich chegara bo''lmasligi kerak'; end if;
  if to_regprocedure('public.t2_narx_signal_sozlama_v1(bigint,bigint,numeric)') is null
     or to_regprocedure('public.t2_narx_davr_v1(bigint,bigint,text,text,integer)') is null
     or to_regprocedure('public._t2_narx_signal_tekshir_v1(bigint,bigint,date,jsonb)') is null then raise exception 'ACC5: funksiya yoq'; end if;
  if has_function_privilege('authenticated', 'public.t2_narx_davr_v1(bigint,bigint,text,text,integer)', 'execute')
     or has_function_privilege('anon', 'public.t2_narx_signal_sozlama_v1(bigint,bigint,numeric)', 'execute')
     or has_function_privilege('service_role', 'public._t2_narx_signal_tekshir_v1(bigint,bigint,date,jsonb)', 'execute') then raise exception 'ACC6: huquq noto''g''ri'; end if;
  if (select count(*) from pg_trigger where tgname = 't2_obyekt_narx_kesh_signal_trg' and not tgisinternal) <> 1 then raise exception 'ACC7: trigger yoq'; end if;
end $$;
rollback;
