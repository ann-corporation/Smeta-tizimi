-- ROLLBACK: 20270304110000_t2_tr_mashina_tannarx_v1. Yozilgan xarajat qatorlari (t2_xarajat) QOLADI: ular haqiqiy hujjat.
-- Akt bilan bog'lanish ustuni faqat bo'sh bo'lsa olib tashlanadi (aks holda qaysi akt yozilgani yo'qoladi va ikki marta yozilishi mumkin).
begin;
set local lock_timeout = '3s';
drop function if exists public.t2_tr_mashina_xarajat_v1(bigint, bigint, uuid, jsonb);
drop function if exists public.t2_tr_mashina_tannarx_v1(bigint, bigint, bigint);
drop function if exists public._t2_tr_mashina_hujjat_v1(bigint, bigint[]);
drop function if exists public._t2_texnika_akt_xarajat_v1(bigint, bigint);
do $rb$
declare v_bor boolean := false;
begin
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_texnika_ijara_akt' and column_name = 'xarajat_id') then
    execute 'select exists (select 1 from public.t2_texnika_ijara_akt where xarajat_id is not null)' into v_bor;
    if v_bor then raise notice 'xarajat_id qoldirildi: yozilgan aktlar bor'; else alter table public.t2_texnika_ijara_akt drop column xarajat_id; end if;
  end if;
end $rb$;
commit;
