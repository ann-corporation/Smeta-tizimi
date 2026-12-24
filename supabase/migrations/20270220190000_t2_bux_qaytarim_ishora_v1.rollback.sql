-- 20270220190000 qaytarilishi: «-abs(summa)» yana «-summa» bo'ladi (faqat ikki provodka funksiyasi). Yozuvlar va jurnal o'zgarmaydi.
do $p$
declare
  r record; d text; n text;
begin
  for r in select to_regprocedure(x.imzo) as oid from unnest(array['public._t2_bux_kerak_avto(bigint)', 'public._t2_bux_kerak_v2(bigint)']) x(imzo) loop
    continue when r.oid is null;
    d := pg_get_functiondef(r.oid);
    n := replace(d, 'case when t.tur = ''qaytarim'' then -abs(t.summa) else t.summa end', 'case when t.tur = ''qaytarim'' then -t.summa else t.summa end');
    if n <> d then execute n; end if;
  end loop;
end $p$;
