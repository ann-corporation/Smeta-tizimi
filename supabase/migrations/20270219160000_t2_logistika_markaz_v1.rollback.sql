-- ROLLBACK: 20270219160000_t2_logistika_markaz_v1. DIQQAT: joylar daftari, bekatlar va qadam joylashuvi o'chadi — kerak bo'lsa avval nusxa oling.
-- Mavjud yuk/bron/hodisa qatorlariga tegilmaydi. BEGIN/COMMIT yo'q.
drop function if exists public.t2_lg_doska_v1(bigint, bigint, jsonb);
drop function if exists public.t2_lg_kerak_saqla_v1(bigint, bigint, uuid, jsonb);
drop function if exists public.t2_lg_qadam_joy_v1(bigint, uuid, jsonb);
drop function if exists public.t2_lg_bekat_belgi_v1(bigint, uuid, jsonb);
drop function if exists public.t2_lg_bekat_tartib_v1(bigint, uuid, jsonb);
drop function if exists public.t2_lg_bekat_ol_v1(bigint, jsonb);
drop function if exists public.t2_lg_bekat_saqla_v1(bigint, bigint, uuid, jsonb);
drop function if exists public.t2_lg_joy_saqla_v1(bigint, bigint, uuid, jsonb);
drop function if exists public.t2_lg_joylar_ol_v1(bigint, bigint, jsonb);
drop function if exists public._t2_lg_nuqta_togri(numeric, numeric);
drop table if exists public.t2_lg_qadam_joy;
drop table if exists public.t2_lg_bekat;
drop table if exists public.t2_lg_joy;
alter table public.t2_yb_yuk drop column if exists kerak_vaqt;
