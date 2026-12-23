-- ROLLBACK: 20270212013400_t2_yuk_bitim_hujjat_v1
-- DIQQAT: t2_yb_reys_hujjat (reys sxemasi, jo'natuvchi/oluvchi nomi), t2_yb_haydovchi_hujjat (guvohnoma) va mashina marka/tirkama ma'lumoti yo'qoladi.
-- Reestrga yozilgan reys bitimlari (manba_jadval='t2_yb_bron') va ularning tomonlari/kartalari o'chiriladi (manba check'i eski holiga qaytishi uchun).
-- BEGIN/COMMIT yo'q.
drop function if exists public.t2_yb_sverka_v1(bigint, jsonb);
drop function if exists public.t2_yb_bitim_bogla_v1(bigint, uuid, jsonb);
drop function if exists public.t2_yb_hujjat_saqla_v1(bigint, uuid, jsonb);
drop function if exists public.t2_yb_hujjat_ol_v1(bigint, bigint);
drop function if exists public._t2_yb_reys_rol_v1(public.t2_yb_bron, bigint);
drop function if exists public._t2_yb_rekvizit_v1(bigint, boolean);
drop table if exists public.t2_yb_reys_hujjat;
drop table if exists public.t2_yb_haydovchi_hujjat;
alter table public.t2_yb_mashina drop constraint if exists t2_yb_mashina_tirkama_chk;
alter table public.t2_yb_mashina drop constraint if exists t2_yb_mashina_marka_chk;
alter table public.t2_yb_mashina drop column if exists tirkama_raqami;
alter table public.t2_yb_mashina drop column if exists marka;
delete from public.t2_bitim where manba_jadval = 't2_yb_bron';
alter table public.t2_bitim drop constraint if exists t2_bitim_manba_jadval_check;
alter table public.t2_bitim add constraint t2_bitim_manba_jadval_check
  check (manba_jadval in ('t2_shartnoma','t2_tomon_aloqa','t2_buyurtma','t2_lab_sinov_sorov','t2_sotuv_bitim','mustaqil'));
delete from public.t2_bitim_turi where kalit = 'yuk_tashish' and not exists (select 1 from public.t2_bitim where turi = 'yuk_tashish');
