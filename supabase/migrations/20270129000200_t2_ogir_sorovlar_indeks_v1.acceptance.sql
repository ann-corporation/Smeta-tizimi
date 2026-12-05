-- Qabul (faqat o'qish): indeks bor, yaroqli, partial, tasdiqlangan F2 predikatiga mos; funksiyalar o'zgarmagan.
do $$
declare v_def text;
begin
  select pg_get_indexdef(i.indexrelid) into v_def
    from pg_index i where i.indexrelid = to_regclass('public.t2_akt_f2_tasdiq_obyekt_ix') and i.indisvalid and i.indisready;
  if v_def is null then raise exception 'OGIR_INDEKS: t2_akt_f2_tasdiq_obyekt_ix yo''q yoki yaroqsiz'; end if;
  if v_def not like '%(obyekt_id, kompaniya_id)%' or v_def not like '%tur = ''f2''%' or v_def not like '%lifecycle_status = ''approved''%' then
    raise exception 'OGIR_INDEKS: ta''rif kutilganidan farq qiladi: %', v_def;
  end if;
  if to_regprocedure('public.t2_obyekt_ustama_yangila_v1(integer)') is null then
    raise exception 'OGIR_INDEKS: ustama yangilovchi yo''q';
  end if;
end $$;
