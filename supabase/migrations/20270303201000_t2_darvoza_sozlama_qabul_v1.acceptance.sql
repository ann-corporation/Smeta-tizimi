-- Qabul: 20270303201000_t2_darvoza_sozlama_qabul_v1. FAQAT O'QIYDI (hech narsa yozmaydi); mos kelmasa xato bilan to'xtaydi.
do $$ declare f text; begin
  foreach f in array array['_t2_dv_raqam_v1(text)', '_t2_dv_aylanma_v1(bigint)', 't2_dv_sozlama_yoz_v1(bigint,bigint,uuid,jsonb)', 't2_dv_holat_v2(bigint,bigint,jsonb)', '_t2_dv_qabul_op_v1(uuid,integer)',
    '_t2_dv_kirim_tirik_v1(bigint,bigint)', 't2_dv_qabul_v1(bigint,bigint,jsonb)'] loop
    if to_regprocedure('public.' || f) is null then raise exception 'funksiya yo''q: %', f; end if;
    if has_function_privilege('anon', 'public.' || f, 'execute') or has_function_privilege('authenticated', 'public.' || f, 'execute') then raise exception 'ochiq funksiya: %', f; end if;
    if not has_function_privilege('service_role', 'public.' || f, 'execute') then raise exception 'service_role chaqira olmaydi: %', f; end if;
  end loop;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_dv_sozlama'::regclass) then raise exception 'RLS o''chiq: t2_dv_sozlama'; end if;
  if has_table_privilege('service_role', 'public.t2_dv_sozlama', 'insert') or has_table_privilege('anon', 'public.t2_dv_sozlama', 'select') then raise exception 'jadval ochiq: t2_dv_sozlama'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.t2_dv_sozlama'::regclass and tgname = 't2_dv_sozlama_qotir' and tgenabled = 'O') then raise exception 'o''zgarmaslik triggeri yo''q: t2_dv_sozlama'; end if;
  -- Sozlanmagan obyekt: avvalgi qoida
  if public._t2_dv_aylanma_v1(-1) is distinct from jsonb_build_object('faol', true, 'boshi', 1200, 'oxiri', 360, 'oraliq', 120, 'sukut', true, 'kim', null, 'vaqt', null) then raise exception 'sukut sozlama kutilmagan'; end if;
  if public._t2_dv_raqam_v1('01 А 123 ВС') is distinct from '01A123BC' then raise exception 'raqam: kirill harflari lotinga kelmadi'; end if;
  if public._t2_dv_qabul_op_v1('00000000-0000-4000-8000-000000000001', 1)::text !~ '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$' then raise exception 'operation_id shakli kutilmagan'; end if;
  if (select provolatile from pg_proc where oid = 'public.t2_dv_qabul_v1(bigint,bigint,jsonb)'::regprocedure) <> 's' then raise exception 't2_dv_qabul_v1 faqat o''qishi kerak'; end if;
end $$;
select 'darvoza_sozlama_qabul_v1 OK' as holat;
