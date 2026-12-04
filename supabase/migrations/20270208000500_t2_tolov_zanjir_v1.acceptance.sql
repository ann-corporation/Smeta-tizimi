-- Acceptance: 20270208000500_t2_tolov_zanjir_v1 (yozmaydi; oxirida rollback).
begin;

do $$
declare r record;
begin
  -- 1. Yangi ustunlar nullable, default YO'Q (NULL = noma'lum, 0 emas)
  for r in select table_name, column_name, is_nullable, column_default
             from information_schema.columns
            where table_schema = 'public'
              and ((table_name = 't2_shartnoma' and column_name in ('retention_foiz', 'retention_muddat'))
                or (table_name = 't2_tolov' and column_name in ('akt_id', 'sub_akt_id'))) loop
    if r.is_nullable <> 'YES' or r.column_default is not null then
      raise exception 'ACCEPT: %.% nullable/defaultsiz emas', r.table_name, r.column_name;
    end if;
  end loop;
  if (select count(*) from information_schema.columns where table_schema = 'public'
        and ((table_name = 't2_shartnoma' and column_name in ('retention_foiz', 'retention_muddat'))
          or (table_name = 't2_tolov' and column_name in ('akt_id', 'sub_akt_id')))) <> 4 then
    raise exception 'ACCEPT: 4 ta ustun kutilgan';
  end if;

  -- 2. Cheklovlar va trigger
  if not exists (select 1 from pg_constraint where conname = 't2_tolov_akt_bitta_chk') then raise exception 'ACCEPT: t2_tolov_akt_bitta_chk yo''q'; end if;
  if not exists (select 1 from pg_constraint where conname = 't2_shartnoma_retention_foiz_chk') then raise exception 'ACCEPT: retention_foiz_chk yo''q'; end if;
  if not exists (select 1 from pg_trigger where tgname = 'trg_t2_tolov_akt_bog' and not tgisinternal) then raise exception 'ACCEPT: trg_t2_tolov_akt_bog yo''q'; end if;

  -- 3. Ruxsat: faqat service_role
  for r in select unnest(array[
             'public.t2_tolov_zanjir_v1(bigint,bigint,bigint,bigint)',
             'public.t2_retention_holat_v1(bigint,bigint,bigint)',
             'public.t2_avans_zachet_v1(bigint,bigint,bigint)']) as f loop
    if has_function_privilege('anon', r.f, 'execute') or has_function_privilege('authenticated', r.f, 'execute') then
      raise exception 'ACCEPT: % anon/authenticated ga ochiq', r.f;
    end if;
    if not has_function_privilege('service_role', r.f, 'execute') then
      raise exception 'ACCEPT: % service_role ga yopiq', r.f;
    end if;
  end loop;
  for r in select unnest(array[
             'public._t2_tolov_zanjir_svod_v1(bigint,bigint,bigint,bigint)',
             'public._t2_tolov_zanjir_sub_aktlar_v1(bigint,bigint,bigint,bigint)',
             'public._t2_retention_hisob_v1(bigint,jsonb,jsonb)',
             'public._t2_avans_zachet_hisob_v1(bigint,jsonb)']) as f loop
    if has_function_privilege('anon', r.f, 'execute') or has_function_privilege('authenticated', r.f, 'execute') then
      raise exception 'ACCEPT: ichki % ochiq', r.f;
    end if;
  end loop;

  -- 4. Mavjud ma'lumot o'zgarmadi: yangi ustunlar bo'sh (migratsiya hech narsa to'ldirmaydi)
  if exists (select 1 from public.t2_tolov where akt_id is not null or sub_akt_id is not null) then
    raise exception 'ACCEPT: migratsiya t2_tolov ni to''ldirmasligi kerak edi';
  end if;
end $$;

rollback;
