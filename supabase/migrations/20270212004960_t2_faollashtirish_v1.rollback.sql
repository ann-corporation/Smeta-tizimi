-- Rollback 20270212004960_t2_faollashtirish_v1. DIQQAT: faollik eslatma belgilari (t2_faollik_nudge) va t2_foydalanuvchi.faollik_eslatma bayrog'i YO'QOLADI;
-- namuna belgisi (t2_obyekt.namuna) olib tashlanadi - mavjud namuna obyektlar oddiy obyekt bo'lib qoladi (ularni oldin ilovada «Namuna - o'chirish» bilan o'chiring).
begin;
drop function if exists public.t2_faollik_nudge_ochir_v1(bigint);
drop function if exists public.t2_faollik_nudge_natija_v1(jsonb);
drop function if exists public.t2_faollik_nudge_navbat_v1(int);
drop function if exists public.t2_namuna_obyekt_ochir_v1(bigint, bigint, bigint, uuid);
drop function if exists public.t2_namuna_obyekt_yarat_v1(bigint, bigint, uuid);
drop function if exists public.t2_faollik_holat_v1(bigint, bigint);
drop function if exists public._t2_faollik_qadamlar_v1(bigint, bigint);
drop table if exists public.t2_faollik_nudge;
alter table public.t2_foydalanuvchi drop column if exists faollik_eslatma;
drop index if exists public.t2_obyekt_namuna_uq;
alter table public.t2_obyekt drop column if exists namuna;
commit;
