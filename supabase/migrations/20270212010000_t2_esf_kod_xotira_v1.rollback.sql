-- Rollback: 20270212010000_t2_esf_kod_xotira_v1. Saqlangan kodlar (faqat qulaylik xotirasi) o'chadi; ESF hujjatlari va Forma 3 ga ta'sir qilmaydi.
drop function if exists public.t2_esf_kod_saqla_v1(bigint, bigint, jsonb, text);
drop function if exists public.t2_esf_kod_ol_v1(bigint, bigint, text[]);
drop function if exists public._t2_esf_nom_kalit(text);
drop table if exists public.t2_esf_kod;
