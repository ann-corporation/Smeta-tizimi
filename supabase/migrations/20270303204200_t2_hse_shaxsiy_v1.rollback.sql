-- 20270303204200 qaytarish: faqat HSH belgilar orasidagi yamoq olib tashlanadi. Hodisa surati bo'lsa to'xtaydi: qaytarilsa u hammaga ochilib qolardi.
begin;
set local lock_timeout = '3s';
do $p$
declare f text; d text;
begin
  if exists (select 1 from public.t2_document_registry where document_type = 'hse_hodisa_surat') then raise exception 'HSE_SHAXSIY_ROLLBACK_NONEMPTY: hodisa suratlari bor'; end if;
  foreach f in array array['_t2_disk_tizim_yoz_ich_v1(bigint,bigint,bigint,text,bigint,text,bigint,text)', 't2_disk_yetim_ishla_v1(integer,integer)', 't2_fayl_explorer_v1(bigint,bigint)', 't2_hm_tizim_hujjat_v1(bigint,bigint,integer)', 't2_boss_documents_v1(bigint,bigint,bigint,bigint,boolean,bigint,integer)', 't2_hse_kengaytma_v1(bigint,bigint,bigint,text)', 't2_hse_hodisa_yoz_v1(bigint,bigint,uuid,bigint,integer,jsonb)', 't2_hse_bekor_v1(bigint,bigint,uuid,text,bigint,text)',
    't2_dv_holat_v1(bigint,bigint,jsonb)', 't2_document_canonical_get_v1(bigint,bigint)', 't2_document_registry_v1(bigint,bigint,bigint,bigint,integer)'] loop
    d := regexp_replace(pg_get_functiondef(('public.' || f)::regprocedure), '/\*HSH\*/.*?/\*/HSH\*/', '', 'g');
    if position('HSH' in d) > 0 then raise exception 'rollback: HSH yamog''i qoldi: %', f; end if;
    execute d;
  end loop;
end $p$;
drop function if exists public._t2_hse_surat_ochiq_v1(bigint, bigint, bigint, bigint);
commit;
