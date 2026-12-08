-- 20270212000900_t2_aosr_imzo_pdf_v1 orqaga: trigger, RPC va t2_aosr_fayl (biriktirilgan fayllar bog'i; R2 fayllari o'zgarmaydi).
begin;
drop trigger if exists t2_aosr_sana_qorovul on public.t2_aosr;
drop function if exists public._t2_aosr_sana_qorovul();
drop function if exists public.t2_aosr_sana_muammo_v1(bigint, bigint, bigint, text, integer);
drop function if exists public.t2_aosr_komissiya_toldir_v1(bigint, bigint, bigint, bigint[], boolean, uuid);
drop function if exists public.t2_aosr_fayl_biriktir_v1(bigint, bigint, bigint, bigint, text, boolean, uuid);
drop function if exists public.t2_aosr_fayllar_v1(bigint, bigint, bigint);
drop table if exists public.t2_aosr_fayl;
commit;
