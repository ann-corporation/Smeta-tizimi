-- Rollback 20270301100000. Namuna va sozlama ma'lumoti bo'lsa ham jadvallar o'chadi — avval eksport qiling.
begin;
drop function if exists public.t2_lab_namuna_amal_v1(bigint, bigint, bigint, text, integer, bigint);
drop function if exists public.t2_lab_namuna_yoz_v1(bigint, bigint, jsonb, uuid);
drop function if exists public.t2_lab_sozlama_saqla_v1(bigint, bigint, jsonb, text, integer);
drop function if exists public.t2_lab_ish_v1(bigint, bigint);
drop table if exists public.t2_lab_namuna;
drop table if exists public.t2_lab_sozlama;
update public.t2_lab_sinov_turi t
   set maydonlar = coalesce((select jsonb_agg(m.e order by m.i) from jsonb_array_elements(t.maydonlar) with ordinality m(e, i)
                              where m.e->>'kalit' not in ('kub1_mpa', 'kub2_mpa', 'kub3_mpa', 'standart_tahrir')), '[]'::jsonb)
 where t.kalit = 'beton_kub';
commit;
