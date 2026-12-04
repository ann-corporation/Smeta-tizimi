-- Rollback: NARX-DINAMIKA R1. Faqat shu migratsiyaning o'zi qo'shgan narsalar; ma'lumot yo'qolmaydi (jadval/trigger qo'shilmagan).
begin;
drop function if exists public.t2_rahbar_pult_pnl_v1(bigint, bigint, bigint, text, text, integer, integer);
drop function if exists public._t2_pul_farq_v1(numeric, numeric);
drop function if exists public._t2_pul_yaxlit_v1(numeric);
drop index if exists public.t2_narx_manba_qator_plat_kod_idx;
drop index if exists public.t2_narx_manba_qator_plat_nom_idx;
commit;
