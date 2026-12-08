drop trigger if exists t2_ai_natija_hajm_tr on public.t2_ai_natija;
drop function if exists public._t2_ai_natija_hajm_tr_v1();
create or replace function public._t2_ai_band_v1(p_tur text, p_daraja integer, p_matn text, p_royxat jsonb default '[]'::jsonb) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select jsonb_build_object('tur', p_tur, 'daraja', p_daraja, 'matn', left(p_matn, 300), 'royxat', coalesce(p_royxat, '[]'::jsonb));
$$;
drop function if exists public._t2_ai_royxat_kes_v1(jsonb, integer);
