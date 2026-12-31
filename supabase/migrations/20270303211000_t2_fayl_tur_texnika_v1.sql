-- 20270303211000 - fayl ruxsati ro'yxatiga uch yangi tur: texnologik karta, texnika nuqsonlar vedomosti, TO grafigi. QO'LLANMAGAN: egasi tasdig'i kerak.
-- _t2_hm_ochiq_tur_v1 (20270303210600) noma'lum turni faqat f2.read egasiga ochadi, shuning uchun usta, mexanik, sifat va dispetcher bu uch hujjatni ocholmasdi,
-- mexanik o'zi tuzganini ham. Uchalasida summa yo'q (vedomost: «Стоимость в ведомости не указывается»). Faqat ro'yxat kengayadi, tartib va boshqa turlar o'zgarmaydi.
-- TARTIB: 20270303210600 dan KEYIN. U hali yo'q bazada bu fayl hech narsa qilmaydi.
begin;
set local lock_timeout = '3s';
do $yama$
declare d text; langar constant text := '''chizma chizma_reviziya '; x text; qosh text := '';
begin
  if to_regprocedure('public._t2_hm_ochiq_tur_v1(text)') is null then raise notice '20270303211000: 20270303210600 yo''q, o''tkazildi'; return; end if;
  foreach x in array array['texnologik_karta', 'texnika_defekt_vedomost', 'texnika_to_grafik'] loop
    if not public._t2_hm_ochiq_tur_v1(x) then qosh := qosh || x || ' '; end if;
  end loop;
  if qosh = '' then return; end if;
  d := pg_get_functiondef('public._t2_hm_ochiq_tur_v1(text)'::regprocedure);
  if (length(d) - length(replace(d, langar, ''))) / length(langar) <> 1 then raise exception '20270303211000: _t2_hm_ochiq_tur_v1 o''zgargan, langar topilmadi'; end if;
  execute replace(d, langar, langar || qosh);
end $yama$;
commit;
