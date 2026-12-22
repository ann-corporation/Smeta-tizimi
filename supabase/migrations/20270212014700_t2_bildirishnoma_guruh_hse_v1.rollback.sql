-- Rollback: hse guruhi olib tashlanadi; saqlangan hse tanlovi ham (aks holda keyingi saqlash GURUH_NOTOGRI bo'ladi).
begin;
set local lock_timeout = '3s';

update public.t2_bildirishnoma_sozlama set guruhlar = guruhlar - 'hse' where guruhlar ? 'hse';

create or replace function public._t2_bildirishnoma_guruhlar_v1() returns text[]
language sql immutable parallel safe set search_path = pg_catalog as $$ select array['hujjat','akt','tomon','chizma','narx','bitim'] $$;
revoke all on function public._t2_bildirishnoma_guruhlar_v1() from public, anon, authenticated;

commit;
