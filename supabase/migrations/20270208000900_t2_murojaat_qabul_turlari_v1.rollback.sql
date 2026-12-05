-- Rollback 20270208000900: ishlatilgan tur o'chirilmaydi (FK/ma'lumot), faqat faol=false; ishlatilmagani o'chiriladi.
begin;
set local lock_timeout = '3s';
update public.t2_tomon_murojaat_turi t set faol = false
 where t.kalit in ('qabul_nuqson', 'kafolat_dalvo') and exists (select 1 from public.t2_tomon_murojaat m where m.turi = t.kalit);
delete from public.t2_tomon_murojaat_turi t
 where t.kalit in ('qabul_nuqson', 'kafolat_dalvo') and not exists (select 1 from public.t2_tomon_murojaat m where m.turi = t.kalit);
commit;
