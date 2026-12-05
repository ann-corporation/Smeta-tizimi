-- 20270208000900 - Q2-a (Buyurtmachi: ekspluatatsiyaga qabul, T3/T5). QO'LLANMAYDI (egasi tasdiqlaydi).
-- Bosh sessiya qarori 05.12: defekt = MUROJAAT turi (P4 izoh emas) - murojaatda ijrochi, muddat, raund, dalil, yopish bor.
-- Mavjud: t2_tomon_murojaat_turi katalogi (20261106240000), talabnoma/ogohlantirish shu yo'l bilan qo'shilgan (20261127000000). Yangi jadval yo'q.
-- Kafolat da'vosini yopilgan aloqa/bekor obyektda ham yozish istisnosi - alohida PR (Q2-c, kafolat_oy bilan).
-- Pul modeli v3: nuqson_karta, kafolat_dalvo - BEPUL (#886 narx jadvalida qotirilgan).
begin;
set local lock_timeout = '3s';
insert into public.t2_tomon_murojaat_turi (kalit, nom, nom_ru, tartib) values
  ('qabul_nuqson',  'Qabul nuqsoni (defekt)', 'Дефект при приёмке',      67),
  ('kafolat_dalvo', 'Kafolat da''vosi',       'Гарантийная претензия',   68)
on conflict (kalit) do update set faol = true;
commit;
