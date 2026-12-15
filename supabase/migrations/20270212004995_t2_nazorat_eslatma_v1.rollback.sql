-- Rollback 20270212004995: funksiyalar, triggerlar, indekslar va ustunlar olinadi.
-- DIQQAT: qator_id / lab_protokol_id / manba to'ldirilgan bo'lsa shu bog'lar yo'qoladi (eslatmalarning o'zi qoladi) - avval arxivlang.
begin;
drop trigger if exists t2_lab_protokol_bog_nomos_trg on public.t2_lab_protokol_bog;
drop trigger if exists t2_lab_protokol_nomos_trg on public.t2_lab_protokol;
drop function if exists public._t2_tomon_lab_nomos_trg_v1();
drop function if exists public._t2_tomon_lab_nomos_v1(bigint);
drop function if exists public.t2_f2_eslatma_bayroq_v1(bigint, bigint, bigint, bigint);
drop function if exists public.t2_tomon_eslatmalar_v1(bigint, bigint, text, text, bigint, bigint, integer);
drop function if exists public.t2_tomon_eslatma_yoz_v1(bigint, bigint, bigint, text, text, text, text, date, bigint, bigint, text, bigint[], uuid);
drop index if exists public.t2_tomon_murojaat_lab_ochiq_uq;
drop index if exists public.t2_tomon_murojaat_kritik_idx;
drop index if exists public.t2_tomon_murojaat_qator_idx;
alter table public.t2_tomon_murojaat drop constraint if exists t2_tomon_murojaat_manba_check;
alter table public.t2_tomon_murojaat drop column if exists manba, drop column if exists lab_protokol_id, drop column if exists qator_id;
commit;
