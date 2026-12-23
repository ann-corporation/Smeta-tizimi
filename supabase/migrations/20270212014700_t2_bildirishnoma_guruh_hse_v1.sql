-- Bildirishnoma sozlamasi: "Mehnat muhofazasi" (hse) tur guruhi. Talab: 20270212010600.
-- Guruh kodlari src/lib/bildirishnoma-sozlama.ts GURUHLAR bilan bir xil.
begin;
set local lock_timeout = '3s';

create or replace function public._t2_bildirishnoma_guruhlar_v1() returns text[]
language sql immutable parallel safe set search_path = pg_catalog as $$ select array['hujjat','akt','tomon','chizma','narx','bitim','hse'] $$;
revoke all on function public._t2_bildirishnoma_guruhlar_v1() from public, anon, authenticated;

commit;
