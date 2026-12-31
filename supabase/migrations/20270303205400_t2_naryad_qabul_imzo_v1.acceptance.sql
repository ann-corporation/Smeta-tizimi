-- 20270303205400 qabul tekshiruvi: FAQAT O'QISH.
do $$ declare f text; begin
  foreach f in array array['_t2_naryad_imzo_roli_v1(text)', '_t2_naryad_imzo_kerak_v1(bigint,text)', '_t2_naryad_brigadir_egasi_v1(bigint)', '_t2_naryad_imzo_yaroqli_v1(bigint,text)', '_t2_naryad_imzo_biriksiz_v1(bigint,text)', '_t2_naryad_qabul_tosiq_v1(bigint,bigint,jsonb)', 't2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text,integer)'] loop
    if to_regprocedure('public.' || f) is null then raise exception 'funksiya yo''q: %', f; end if;
    if has_function_privilege('anon', 'public.' || f, 'execute') or has_function_privilege('authenticated', 'public.' || f, 'execute') then raise exception 'brauzerga ochiq: %', f; end if;
    if not has_function_privilege('service_role', 'public.' || f, 'execute') then raise exception 'service_role chaqira olmaydi: %', f; end if;
  end loop;
  foreach f in array array['t2_naryad_yoz_v1(bigint,bigint,uuid,text,bigint,integer,jsonb)', 't2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text,integer)', 't2_maydon_ol_v1(bigint,bigint,text,jsonb)'] loop
    if position('/*NQI*/' in pg_get_functiondef(('public.' || f)::regprocedure)) = 0 then raise exception 'NQI yamog''i yo''q: %', f; end if;
  end loop;
  if to_regprocedure('public.t2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text)') is not null then raise exception 'imzo funksiyasining eski ko''rinishi qolgan'; end if;
end $$;
select 'naryad_qabul_imzo_v1 OK' as holat;
