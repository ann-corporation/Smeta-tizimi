-- 20270220160000 qaytarilishi: «-abs(summa)» yana «-summa» bo'ladi (faqat shu migratsiya yamagan o'qish obyektlarida). Yozuvlar o'zgarmaydi.
do $p$
declare
  r record; d text; n text; v_opt text;
  nomlar constant text[] := array['t2_qarz_svod_v1', 't2_qarzdorlik_royxat_v1', 't2_zakazchik_bugun_v1', 't2_yet_tolov_holati_v1', '_t2_grafik_json_v1',
    't2_sub_tolov_holati_v1', '_t2_tolov_zanjir_sub_aktlar_v1', '_t2_tolov_zanjir_aktlar_v1', 't2_tolov_zanjir_v1', '_t2_tolov_ogoh_v1', '_t2_tomon_tolov_ogoh_v1'];
begin
  for r in select p.oid from pg_proc p where p.proname = any (nomlar) and p.pronamespace = 'public'::regnamespace and p.prokind = 'f' loop
    d := pg_get_functiondef(r.oid);
    n := regexp_replace(d, '(case when (\w+)\.tur = ''qaytarim'' then )-abs\(\2\.summa\)( else \2\.summa end)', '\1-\2.summa\3', 'g');
    if n <> d then execute n; end if;
  end loop;

  d := pg_get_functiondef('public.t2_agent_fakt_v1(bigint,bigint,text[],bigint)'::regprocedure);
  n := replace(d, 'coalesce(sum(case when tur = ''qaytarim'' then -abs(summa) else summa end), 0)) from t2_tolov where', 'coalesce(sum(summa), 0)) from t2_tolov where');
  if n <> d then execute n; end if;

  d := pg_get_viewdef('public.t2_bux_dashboard'::regclass);
  n := regexp_replace(d, '(sum\()abs\(((?:t2_tolov\.)?summa)\)(\) FILTER)', '\1\2\3');
  if n <> d then
    select ' with (' || array_to_string(c.reloptions, ', ') || ')' into v_opt from pg_class c where c.oid = 'public.t2_bux_dashboard'::regclass and c.reloptions is not null;
    execute 'create or replace view public.t2_bux_dashboard' || coalesce(v_opt, '') || ' as ' || n;
  end if;
end $p$;
