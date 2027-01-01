-- 20270303211000 qabul tekshiruvi: FAQAT O'QISH.
do $a$
declare x text;
begin
  if to_regprocedure('public._t2_hm_ochiq_tur_v1(text)') is null then raise notice '20270303210600 yo''q: tekshiriladigan narsa yo''q'; return; end if;
  foreach x in array array['texnologik_karta', 'texnika_defekt_vedomost', 'texnika_to_grafik', 'defekt_vedomost', 'chizma'] loop
    if not public._t2_hm_ochiq_tur_v1(x) then raise exception '% ochiq emas', x; end if;
  end loop;
  foreach x in array array['f2_hujjat', 'texnika_tamir', 'gsm', 'nomalum'] loop
    if public._t2_hm_ochiq_tur_v1(x) then raise exception '% ochilib qoldi', x; end if;
  end loop;
end $a$;
