begin;
drop function if exists public.t2_token_narx_formula_tasdiqla_v1(bigint, text, text, jsonb, uuid);
drop function if exists public.t2_token_narx_hisob_v1(text, text, numeric);
-- Formula seed qatorlari: ishlatilmagan (token 0, tasdiqlanmagan) bo'lsa o'chiriladi; tasdiqlangani saqlanadi (narx tarixi yo'qolmaydi).
delete from public.t2_token_narx_tolovchi where amal_kodi in ('f2_hujjat', 'f3_hujjat') and tolovchi = 'hujjat_yasovchi' and holat = 'tasdiqlanmagan' and token = 0;
alter table public.t2_token_narx_tolovchi drop constraint if exists t2_token_narx_tolovchi_bepul_formula;
alter table public.t2_token_narx_tolovchi drop constraint if exists t2_token_narx_tolovchi_formula;
alter table public.t2_token_narx_tolovchi
  drop column if exists max_narx, drop column if exists min_narx, drop column if exists pogonalar,
  drop column if exists stavka, drop column if exists baza, drop column if exists x_manba, drop column if exists formula_turi;
drop function if exists public._t2_token_narx_pogona_togri(jsonb);
commit;
