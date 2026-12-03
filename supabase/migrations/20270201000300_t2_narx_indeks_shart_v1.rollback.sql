-- Rollback: NARX-DINAMIKA-F3. ⚠️ Kiritilgan indekslar va shartnoma shartlari yo'qoladi — avval eksport qiling.
-- F1 tutashuvi (_t2_narx_indeks_koef_v1) F1 dagi holatiga (doim NULL) QAYTARILADI, o'chirilmaydi (t2_narx_joriy_v1 unga tayanadi).
begin;
create or replace function public._t2_narx_indeks_koef_v1(
  p_kompaniya_id bigint, p_kat text, p_hudud text, p_sana date, p_baza_sana date)
returns numeric language sql stable security definer set search_path to ''
as $$ select null::numeric $$;
drop function if exists public.t2_shartnoma_narx_shart_royxat_v1(bigint, bigint, bigint);
drop function if exists public.t2_shartnoma_narx_shart_saqla_v1(bigint, bigint, bigint, jsonb, integer, uuid);
drop function if exists public.t2_narx_indeks_royxat_v1(bigint, bigint);
drop function if exists public.t2_narx_indeks_bekor_v1(bigint, bigint, bigint, integer, uuid);
drop function if exists public.t2_narx_indeks_yoz_v1(bigint, bigint, uuid, jsonb);
drop function if exists public.t2_narx_indeks_koef_info_v1(bigint, text, text, date, date);
drop table if exists public.t2_shartnoma_narx_shart;
drop table if exists public.t2_narx_indeks;
commit;
