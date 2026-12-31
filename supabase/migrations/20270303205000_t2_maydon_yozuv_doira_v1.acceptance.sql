-- 20270303205000 qabul tekshiruvi: FAQAT O'QISH.
do $$ declare f text; begin
  foreach f in array array['t2_naryad_usta_bajarildi_v1(bigint,bigint,uuid,bigint,integer,jsonb,boolean,text)', 't2_naryad_ol_v1(bigint,bigint,text,jsonb)', 't2_maydon_ol_v1(bigint,bigint,text,jsonb)', 't2_fakt_yoz_v2(bigint,date,jsonb,bigint,uuid,text,text,text)', 't2_zayavka_sorov_v1(bigint,bigint,bigint,text,numeric,text,date,text,uuid)', 't2_naryad_yoz_v1(bigint,bigint,uuid,text,bigint,integer,jsonb)', 't2_m29_bajar_v2(bigint,bigint,bigint,text,jsonb,uuid,boolean,boolean)', case when to_regprocedure('public.t2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text,integer)') is null then 't2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text)' else 't2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text,integer)' end, 't2_addrepl_execute_v1(jsonb)', 't2_fakt_smetadan_tashqari_v1(bigint,bigint,bigint,text,bigint,bigint,text,text,text,numeric,date,text,jsonb,bigint,boolean,uuid,integer)'] loop
    if position('/*MYD*/' in pg_get_functiondef(('public.' || f)::regprocedure)) = 0 then raise exception 'maydon yozuvi himoyasi yo''q: %', f; end if;
    if has_function_privilege('anon', 'public.' || f, 'execute') or has_function_privilege('authenticated', 'public.' || f, 'execute') then raise exception 'brauzerga ochiq: %', f; end if;
  end loop;
  if (select count(*) from regexp_matches(pg_get_functiondef('public.t2_naryad_yoz_v1(bigint,bigint,uuid,text,bigint,integer,jsonb)'::regprocedure), '_t2_maydon_begona_obyekt_v1', 'g')) <> 2 then raise exception 'naryad amallarida obyekt tekshiruvi to''liq emas'; end if;
  if has_function_privilege('anon', 'public._t2_naryad_mazmun_v1(bigint)', 'execute') then raise exception 'yordamchi brauzerga ochiq'; end if;
  if has_function_privilege('anon', 'public._t2_maydon_begona_obyekt_v1(bigint,bigint,bigint)', 'execute') then raise exception 'yordamchi brauzerga ochiq'; end if;
end $$;
select 'maydon_yozuv_doira_v1 OK' as holat;
