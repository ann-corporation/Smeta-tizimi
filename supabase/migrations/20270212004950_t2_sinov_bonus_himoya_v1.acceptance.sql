-- Acceptance: SINOV-BONUS-HIMOYA-20261215. Faqat o'qiydi (yozuv YO'Q); noto'g'ri bo'lsa xato ko'taradi.
do $$
declare t text; f text;
begin
  foreach t in array array['t2_token_sinov_sozlama', 't2_token_sinov_telefon', 't2_token_sinov_kutish', 't2_token_sinov_audit', 't2_telefon_gateway_log'] loop
    if to_regclass('public.' || t) is null then raise exception 'ACCEPT: % yoq', t; end if;
    if not (select relrowsecurity from pg_class where oid = ('public.' || t)::regclass) then raise exception 'ACCEPT: % RLS o''chiq', t; end if;
    if has_table_privilege('anon', 'public.' || t, 'select') or has_table_privilege('authenticated', 'public.' || t, 'select') then raise exception 'ACCEPT: % anon/authenticated ochiq', t; end if;
  end loop;
  if exists (select 1 from public.t2_token_sinov_sozlama where placeholder is not true) then raise exception 'ACCEPT: sozlama placeholder=true bolishi kerak (egasi tahrirlamagan)'; end if;
  if (select qiymat from public.t2_token_sinov_sozlama where kalit = 'kunlik_limit') is distinct from 200 then raise exception 'ACCEPT: kunlik_limit sukut 200 emas'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.t2_token_harakat'::regclass and tgname = 't2_sinov_bonus_a_darvoza' and not tgisinternal) then raise exception 'ACCEPT: darvoza trigger yoq'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.t2_token_harakat'::regclass and tgname = 't2_sinov_bonus_bir_marta' and not tgisinternal) then raise exception 'ACCEPT: bir-marta trigger yoq'; end if;
  if 't2_sinov_bonus_a_darvoza' > 't2_sinov_bonus_bir_marta' then raise exception 'ACCEPT: darvoza bir-martadan oldin ishlashi kerak'; end if;
  foreach f in array array['t2_telefon_gateway_boshla_v1(bigint,text,text,uuid)', 't2_telefon_gateway_yozuv_v1(bigint,text,text,text)', 't2_telefon_gateway_kod_v1(bigint)', 't2_telefon_gateway_tasdiqla_v1(bigint,bigint)',
      't2_token_sinov_holat_v1(bigint)', 't2_token_sinov_sozlama_saqla_v1(bigint,text,numeric,uuid)', 't2_token_sinov_shubhali_royxat_v1(bigint,integer)', 't2_token_sinov_amal_v1(bigint,bigint,text,text,uuid)',
      't2_telefon_telegram_tasdiqla_v1(bigint,text,text)', 't2_sinov_boshlash_v1(bigint,uuid)'] loop
    if to_regprocedure('public.' || f) is null then raise exception 'ACCEPT: funksiya % yoq', f; end if;
    if has_function_privilege('anon', 'public.' || f, 'execute') or has_function_privilege('authenticated', 'public.' || f, 'execute') then raise exception 'ACCEPT: % anon/authenticated ga ochiq', f; end if;
    if not has_function_privilege('service_role', 'public.' || f, 'execute') then raise exception 'ACCEPT: % service_role ga yopiq', f; end if;
  end loop;
  -- Bir telefon_e164 - bir hisob (mavjud noyob indeks), bir bonus - bir telefon (PK)
  if not exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 't2_foydalanuvchi' and indexname = 't2_foydalanuvchi_telefon_e164_uq') then raise exception 'ACCEPT: telefon_e164 noyob indeksi yoq'; end if;
  -- Takroriy bonus yoq (mavjud qoriqchi)
  if exists (select 1 from public.t2_token_sinov_bonus_hisob group by foydalanuvchi_id having count(*) > 1) then raise exception 'ACCEPT: sinov bonusi takror'; end if;
  if exists (select 1 from public.t2_token_sinov_telefon t join public.t2_token_sinov_telefon u on u.telefon_e164 = t.telefon_e164 and u.foydalanuvchi_id <> t.foydalanuvchi_id) then raise exception 'ACCEPT: bir telefon ikki hisobga bonus'; end if;
end $$;
