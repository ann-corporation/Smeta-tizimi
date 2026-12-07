-- Acceptance 20270208000900 (faqat o'qish).
select 'ACC1' as t, count(*) = 2 as ok from public.t2_tomon_murojaat_turi where kalit in ('qabul_nuqson', 'kafolat_dalvo') and faol and nom_ru is not null;
