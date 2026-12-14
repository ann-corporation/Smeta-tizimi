-- Rollback: 20270212003800 t2_korzinka_30kun_v1
-- Avto-o'chirilgan yozuvlar QAYTARILMAYDI (30 kun muddat berilgan; zaxira snapshot/R2 arxivdan).
-- t2_korzinka ko'rinishidagi qo'shimcha oxirgi ustun `ochirgan_id` QOLDIRILADI: create or replace view ustunni olib tashlay olmaydi,
-- drop+create esa ko'rinishning jonli grantlarini yo'qotadi. Ustun zararsiz (hech kim talab qilmasa o'qilmaydi); eski mijozlar ustunlarni nomi bilan o'qiydi.
drop function if exists public.t2_korzinka_tozala_v1(integer, integer, bigint);
drop function if exists public.t2_korzinka_bogliq_v1(regclass, bigint);
alter table public.t2_arxiv_yozuv drop column if exists tozalash_urinish;
alter table public.t2_arxiv_yozuv drop column if exists tozalash_xato;
