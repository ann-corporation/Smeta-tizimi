-- Qabul (migratsiyadan keyin, faqat o'qish): jadvallar, ustunlar, indekslar, RLS, ruxsatlar, tur cheklovi, ko'rinish ustunlari.
-- Ma'lumotli sinov: supabase/tests/aosr-yadro-pglite.mjs (sintetik PGlite).
do $$
declare t text;
begin
  foreach t in array array['t2_aosr_seriya', 't2_aosr_shablon', 't2_aosr_sinov', 't2_aosr_ijro_varaq', 't2_aosr_ijro_bog'] loop
    if to_regclass('public.' || t) is null then raise exception 'AOSR_YADRO: % yo''q', t; end if;
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then raise exception 'AOSR_YADRO: % RLS yoqilmagan', t; end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('authenticated', 'public.' || t, 'select') then
      raise exception 'AOSR_YADRO: % anon/authenticated ga ochiq', t;
    end if;
  end loop;
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 't2_aosr'
        and column_name in ('seriya_id', 'subpudratchi_nom', 'asos_aosr_id', 'materiallar_json')) <> 4 then raise exception 'AOSR_YADRO: t2_aosr ustunlari yo''q'; end if;
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_aosr_bog' and column_name = 'bosqich') then
    raise exception 'AOSR_YADRO: t2_aosr_bog.bosqich yo''q';
  end if;
  if not exists (select 1 from pg_constraint where conname = 't2_aosr_tur_check' and pg_get_constraintdef(oid) like '%ustanovka%') then raise exception 'AOSR_YADRO: tur cheklovida ustanovka yo''q'; end if;
  if to_regclass('public.t2_aosr_seriya_raqam_uq') is null or to_regclass('public.t2_aosr_obyekt_tur_raqam_v2_uq') is null then raise exception 'AOSR_YADRO: noyoblik indekslari yo''q'; end if;
  if to_regclass('public.t2_aosr_obyekt_tur_raqam_uq') is not null then raise exception 'AOSR_YADRO: eski obyekt-bo''yicha noyoblik indeksi hali bor'; end if;
  -- reestr ko'rinishi: eski ustunlar joyida, yangilari oxirida
  if (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 't2_aosr_reestr_v2'
        and column_name in ('id', 'raqam', 'holat', 'boglangan_ish_soni', 'protokol_soni', 'seriya_kod', 'seriya_nom', 'subpudratchi_nom', 'asos_aosr_id', 'materiallar_json', 'seriya_id')) <> 11 then
    raise exception 'AOSR_YADRO: t2_aosr_reestr_v2 ustunlari to''liq emas';
  end if;
  if has_table_privilege('anon', 'public.t2_aosr_reestr_v2', 'select') or has_table_privilege('authenticated', 'public.t2_aosr_reestr_v2', 'select') then
    raise exception 'AOSR_YADRO: t2_aosr_reestr_v2 anon/authenticated ga ochiq';
  end if;
  -- pul/smeta jadvallariga tegilmagan
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_qator' and column_name in ('seriya_id', 'bosqich', 'hajm_natural')) then
    raise exception 'AOSR_YADRO: t2_qator o''zgargan';
  end if;
end $$;
