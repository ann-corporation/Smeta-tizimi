-- Qaytarish: 20270302240000_t2_yuk_kartali_haydovchi_v1. Reyslar, haydovchi kartochkalari va hodisa jurnali qoladi; reysdagi kartochka bog'i yo'qoladi
-- (reys yana «haydovchi tayinlanmagan» ko'rinadi, qadamlarni dispetcher mavjud yo'l bilan davom ettiradi).
begin;
drop trigger if exists t2_yb_karta_tozala on public.t2_yb_bron;
drop function if exists public._t2_yb_karta_trg();
drop function if exists public.t2_yb_karta_tayinla_v1(bigint, uuid, jsonb);
drop function if exists public.t2_yb_karta_qadam_v1(bigint, uuid, jsonb);
drop function if exists public.t2_yb_karta_reys_ol_v1(bigint, jsonb);
drop function if exists public.t2_yb_karta_haydovchi_ol_v1(bigint, bigint);
drop function if exists public.t2_yb_haqim_v1(bigint, jsonb);
drop index if exists public.t2_yb_bron_karta_idx;
drop index if exists public.t2_yb_bron_tashuvchi_idx;
alter table public.t2_yb_bron drop column if exists haydovchi_karta_id;
notify pgrst, 'reload schema';
commit;
