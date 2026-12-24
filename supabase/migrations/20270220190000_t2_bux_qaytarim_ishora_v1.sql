-- PROVODKADA QAYTARIM ISHORASI: qaytarilgan pul buxgalteriya provodkasida ham to'lovdan BIR MARTA ayiriladi (100 to'landi, 30 qaytarildi = 70). Egasi tasdiqladi (2026-12-24).
-- Sabab: forma va t2_tolov_yoz qaytarimni MANFIY, 1C sverka va bank importi MUSBAT saqlaydi; «bo'lishi kerak» to'plami «-summa» derdi: manfiy yozuv +30 provodka berib, jami 130 bo'lardi.
-- Yechim: «-summa» o'rniga «-abs(summa)» (20270220160000 dagi o'qish qoidasi bilan bir xil). Qaytarim provodkasi avvalgidek qizil storno:
-- o'sha Dt/Kt hisoblar, minus summa (docs/architecture/BUXGALTERIYA_V1.md, «To'lov qaytarim» qatori). Musbat saqlangan qaytarim natijasi o'zgarmaydi.
--
-- FAQAT ishora: hisoblar, QQS, moslik kalitlari, sinxron va boshqa manbalar TEGILMAYDI. t2_tolov va yozilgan provodkalar bu yerda O'ZGARMAYDI
-- (jurnal o'zgarmas; oldin noto'g'ri yozilgan qator bo'lsa, keyingi odatdagi sinxron farqni storno qilib yozadi, yopiq oyga yozmaydi).
-- Yangi obyekt va ruxsat yo'q; ta'riflar amaldagisidan olinadi (matn yamog'i), qayta qo'llash zararsiz.

do $p$
declare
  r record; d text; n text;
  eski constant text := 'case when t.tur = ''qaytarim'' then -t.summa else t.summa end';
  yangi constant text := 'case when t.tur = ''qaytarim'' then -abs(t.summa) else t.summa end';
begin
  for r in select x.imzo, to_regprocedure(x.imzo) as oid
             from unnest(array['public._t2_bux_kerak_avto(bigint)', 'public._t2_bux_kerak_v2(bigint)']) x(imzo) loop
    if r.oid is null then raise exception 'BUX_QAYTARIM: % topilmadi', r.imzo; end if;
    d := pg_get_functiondef(r.oid);
    n := replace(d, eski, yangi);
    if n <> d then execute n;
    elsif position(yangi in d) = 0 then raise exception 'BUX_QAYTARIM: % langari topilmadi', r.imzo; end if;
  end loop;
end $p$;
