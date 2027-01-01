-- ACCEPTANCE 20270303182000_t2_muddat_moliyachi_v1 (faqat o'qiydi): xato bo'lsa EXCEPTION.
do $acc$
declare f text; x record;
begin
  foreach f in array array['public._t2_tomon_obyekt_boyit_v1(bigint,jsonb)',
    'public._t2_json_tanla_v1(jsonb,text[])',
    'public._t2_pulsiz_json_v1(jsonb,text)',
    'public._t2_moliyachi_qirq_v1(bigint,bigint,jsonb)',
    'public.t2_shartnoma_muddat_ol_v1(bigint,bigint,bigint)',
    'public.t2_shartnoma_muddat_yoz_v1(bigint,bigint,bigint,date,date,text,uuid)',
    'public.t2_moliyachi_korinish_v1(bigint,bigint)'] loop
    if to_regprocedure(f) is null then raise exception 'ACC: % yo''q', f; end if;
    if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') then raise exception 'ACC: % anon/authenticated uchun ochiq', f; end if;
    if not (select p.prosecdef from pg_proc p where p.oid = to_regprocedure(f)) then raise exception 'ACC: % security definer emas', f; end if;
  end loop;
  for x in select * from (values
    ('public.t2_zakazchik_bugun_v1(bigint,bigint)', $q$_t2_tomon_obyekt_boyit_v1$q$, null),
    ('public.t2_zakazchik_obyektlar_v2(bigint,bigint,bigint,boolean)', $q$_t2_tomon_obyekt_boyit_v1$q$, null)
  ) as v(imzo, belgi, orniga) loop
    if position(x.belgi in pg_get_functiondef(x.imzo::regprocedure)) = 0 and coalesce(position(x.orniga in pg_get_functiondef(x.imzo::regprocedure)), 0) = 0 then raise exception 'ACC: % yamalmagan (%)', x.imzo, x.belgi; end if;
  end loop;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_shartnoma' and column_name = 'tugash_sana' and data_type = 'date') then
    raise exception 'ACC: t2_shartnoma.tugash_sana yo''q';
  end if;
end $acc$;
