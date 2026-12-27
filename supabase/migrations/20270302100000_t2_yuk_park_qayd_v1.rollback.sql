-- Qaytarish: 20270302100000_t2_yuk_park_qayd_v1. Qo'shilgan hujjat muddati va reys qaydlari o'chadi; bron, yuk, haydovchi qoladi.
drop function if exists public.t2_yb_park_qayd_ol_v1(bigint, jsonb);
drop function if exists public.t2_yb_park_haydovchi_v1(bigint, uuid, jsonb);
drop function if exists public.t2_yb_park_mashina_hujjat_v1(bigint, uuid, jsonb);
drop function if exists public.t2_yb_reys_qayd_v1(bigint, uuid, jsonb);
drop function if exists public.t2_yb_reys_qayd_ol_v1(bigint, bigint);
drop table if exists public.t2_yb_mashina_hujjat;
drop table if exists public.t2_yb_reys_qayd;
alter table public.t2_yb_haydovchi drop column if exists mashina_id;
alter table public.t2_yb_haydovchi drop column if exists dam;
alter table public.t2_yb_haydovchi drop column if exists guvohnoma_raqam;
alter table public.t2_yb_haydovchi drop column if exists guvohnoma_muddat;
