-- 20270303204100 qabul tekshiruvi: FAQAT O'QISH.
do $$ declare f text; begin
  foreach f in array array['t2_hr_hse_royxat_v1(bigint,bigint,bigint)', 't2_hr_hse_instruktaj_yoz_v1(bigint,bigint,uuid,bigint,text,date,text,text,bigint[])', 't2_hr_hse_instruktaj_bekor_v1(bigint,bigint,uuid,bigint,text)',
    't2_hse_kengaytma_v1(bigint,bigint,bigint,text)', 't2_hse_naryad_yoz_v1(bigint,bigint,uuid,bigint,text,text,text,text,date,date,text,text,text,jsonb,bigint[],text)',
    't2_hse_naryad_amal_v1(bigint,bigint,uuid,bigint,text,date,text,bigint[],boolean[])', 't2_hse_siz_yoz_v1(bigint,bigint,uuid,bigint,date,jsonb,boolean)',
    't2_hse_guvohnoma_yoz_v1(bigint,bigint,uuid,bigint,text,text,date,date,integer,text)', 't2_hse_hodisa_yoz_v1(bigint,bigint,uuid,bigint,integer,jsonb)',
    't2_hse_chora_yoz_v1(bigint,bigint,uuid,bigint,jsonb)', 't2_hse_bekor_v1(bigint,bigint,uuid,text,bigint,text)'] loop
    if position('/*HSD*/' in pg_get_functiondef(('public.' || f)::regprocedure)) = 0 then raise exception 'doira tekshiruvi yo''q: %', f; end if;
  end loop;
  foreach f in array array['t2_hr_hse_royxat_v1(bigint,bigint,bigint)', 't2_hse_kengaytma_v1(bigint,bigint,bigint,text)', 't2_hse_hodisa_yoz_v1(bigint,bigint,uuid,bigint,integer,jsonb)', '_t2_hse_doira_v1(bigint,bigint)', '_t2_hse_kadr_doira_v1(bigint,bigint,bigint)'] loop
    if has_function_privilege('anon', 'public.' || f, 'execute') or has_function_privilege('authenticated', 'public.' || f, 'execute') then raise exception 'brauzerga ochiq: %', f; end if;
    if not has_function_privilege('service_role', 'public.' || f, 'execute') then raise exception 'service_role chaqira olmaydi: %', f; end if;
    if not exists (select 1 from pg_proc p where p.oid = ('public.' || f)::regprocedure and p.prosecdef and p.proconfig::text like '%search_path%') then raise exception 'security definer / search_path: %', f; end if;
  end loop;
end $$;
select 'hse_doira_v1 OK' as holat;
