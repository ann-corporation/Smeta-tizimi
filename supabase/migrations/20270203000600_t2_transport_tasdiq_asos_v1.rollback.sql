-- Rollback: T2_TRANSPORT_TASDIQ_ASOS_V1. Mavjud himoya (t2_akt_transport_guard_trg) va allaqachon yozilgan audit yozuvlari saqlanadi.
drop trigger if exists t2_akt_transport_asos_trg on public.t2_akt;
drop function if exists public._t2_akt_transport_asos_v1();
