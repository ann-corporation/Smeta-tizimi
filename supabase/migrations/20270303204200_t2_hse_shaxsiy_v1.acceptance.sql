-- 20270303204200 qabul tekshiruvi: FAQAT O'QISH.
do $$ declare f text; begin
  foreach f in array array['_t2_disk_tizim_yoz_ich_v1(bigint,bigint,bigint,text,bigint,text,bigint,text)', 't2_disk_yetim_ishla_v1(integer,integer)', 't2_fayl_explorer_v1(bigint,bigint)', 't2_hm_tizim_hujjat_v1(bigint,bigint,integer)', 't2_boss_documents_v1(bigint,bigint,bigint,bigint,boolean,bigint,integer)', 't2_hse_kengaytma_v1(bigint,bigint,bigint,text)', 't2_hse_hodisa_yoz_v1(bigint,bigint,uuid,bigint,integer,jsonb)', 't2_hse_bekor_v1(bigint,bigint,uuid,text,bigint,text)',
    't2_dv_holat_v1(bigint,bigint,jsonb)', 't2_document_canonical_get_v1(bigint,bigint)', 't2_document_registry_v1(bigint,bigint,bigint,bigint,integer)'] loop
    if position('/*HSH*/' in pg_get_functiondef(('public.' || f)::regprocedure)) = 0 then raise exception 'shaxsiy ma''lumot tekshiruvi yo''q: %', f; end if;
  end loop;
  foreach f in array array['_t2_disk_tizim_yoz_ich_v1(bigint,bigint,bigint,text,bigint,text,bigint,text)', 't2_disk_yetim_ishla_v1(integer,integer)', 't2_fayl_explorer_v1(bigint,bigint)', 't2_hm_tizim_hujjat_v1(bigint,bigint,integer)', 't2_boss_documents_v1(bigint,bigint,bigint,bigint,boolean,bigint,integer)', 't2_hse_kengaytma_v1(bigint,bigint,bigint,text)', 't2_hse_hodisa_yoz_v1(bigint,bigint,uuid,bigint,integer,jsonb)', 't2_hse_bekor_v1(bigint,bigint,uuid,text,bigint,text)',
    't2_dv_holat_v1(bigint,bigint,jsonb)', 't2_document_canonical_get_v1(bigint,bigint)', 't2_document_registry_v1(bigint,bigint,bigint,bigint,integer)', '_t2_hse_surat_ochiq_v1(bigint,bigint,bigint,bigint)'] loop
    if has_function_privilege('anon', 'public.' || f, 'execute') or has_function_privilege('authenticated', 'public.' || f, 'execute') then raise exception 'brauzerga ochiq: %', f; end if;
    if not has_function_privilege('service_role', 'public.' || f, 'execute') then raise exception 'service_role chaqira olmaydi: %', f; end if;
    if not exists (select 1 from pg_proc p where p.oid = ('public.' || f)::regprocedure and p.prosecdef and p.proconfig::text like '%search_path%') then raise exception 'security definer / search_path: %', f; end if;
  end loop;
end $$;
select 'hse_shaxsiy_v1 OK' as holat;
