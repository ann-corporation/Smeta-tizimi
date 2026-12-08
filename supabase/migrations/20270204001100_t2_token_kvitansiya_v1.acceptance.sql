-- Acceptance: T2-TOKEN-KVITANSIYA-001. Faqat o'qiydi (yozuv YO'Q); noto'g'ri bo'lsa xato ko'taradi.
do $$
begin
  if to_regclass('public.t2_token_kvitansiya') is null then raise exception 'ACCEPT: t2_token_kvitansiya yoq'; end if;
  if to_regclass('public.t2_token_sinov_bonus_hisob') is null then raise exception 'ACCEPT: t2_token_sinov_bonus_hisob yoq'; end if;
  if (select qqs_foiz from public.t2_token_sozlama where id = 1) is null then raise exception 'ACCEPT: qqs_foiz sozlanmagan (NULL = noma''lum)'; end if;
  -- o'zgarmas: UPDATE/DELETE trigger
  if not exists (select 1 from pg_trigger where tgrelid = 'public.t2_token_kvitansiya'::regclass and tgname = 't2_token_kvitansiya_ozgarmas' and not tgisinternal) then raise exception 'ACCEPT: kvitansiya ozgarmas trigger yoq'; end if;
  -- daftar -> kvitansiya va sinov bonus trigerlari
  if not exists (select 1 from pg_trigger where tgrelid = 'public.t2_token_harakat'::regclass and tgname = 't2_token_kvitansiya_trg' and not tgisinternal) then raise exception 'ACCEPT: kvitansiya trigger yoq'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.t2_token_harakat'::regclass and tgname = 't2_sinov_bonus_bir_marta' and not tgisinternal) then raise exception 'ACCEPT: sinov bonus trigger yoq'; end if;
  -- anon/authenticated jadvalga tegmaydi, qaytarish/royxat faqat service_role
  if has_table_privilege('anon', 'public.t2_token_kvitansiya', 'select') or has_table_privilege('authenticated', 'public.t2_token_kvitansiya', 'select') then raise exception 'ACCEPT: kvitansiya jadvali ochiq'; end if;
  if has_function_privilege('authenticated', 'public.t2_token_kvitansiya_qaytar_v1(bigint,bigint,text,text,uuid)', 'execute')
     or has_function_privilege('anon', 'public.t2_token_kvitansiya_qaytar_v1(bigint,bigint,text,text,uuid)', 'execute') then raise exception 'ACCEPT: qaytarish RPC ochiq'; end if;
  if not has_function_privilege('service_role', 'public.t2_token_kvitansiya_royxat_v1(bigint,bigint,integer,bigint)', 'execute') then raise exception 'ACCEPT: royxat RPC service_role ga yoq'; end if;
  -- bir kvitansiya = bir sarf (operation_id unique), bir sarfga bir qaytarish (mavjud unikal indeks)
  if not exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 't2_token_kvitansiya' and indexdef ilike '%unique%(operation_id)%') then raise exception 'ACCEPT: operation_id unikal emas'; end if;
  -- referal: standart OCHIQ EMAS (egasi raqamlarni tasdiqlaguncha), kompaniya referali o'chiq, har akkaunt bir marta taklif qilinadi
  if exists (select 1 from public.t2_token_sozlama where id = 1 and (referal_kompaniya_yoqilgan or referal_foiz is null or referal_max_token is null or referal_oy_limit is null)) then raise exception 'ACCEPT: referal sozlamasi'; end if;
  if to_regclass('public.t2_token_referal') is null then raise exception 'ACCEPT: t2_token_referal yoq'; end if;
  if not exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 't2_token_referal' and indexdef ilike '%unique%(taklif_qilingan_id)%') then raise exception 'ACCEPT: taklif_qilingan_id unikal emas'; end if;
  if has_function_privilege('authenticated', 'public.t2_token_referal_bogla_v1(bigint,text,text,uuid)', 'execute') then raise exception 'ACCEPT: referal RPC ochiq'; end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.t2_token_harakat'::regclass and tgname = 't2_token_referal_xarid' and not tgisinternal) then raise exception 'ACCEPT: referal trigger yoq'; end if;
  -- bir foydalanuvchi — bir sinov bonusi qatori
  if exists (select 1 from public.t2_token_sinov_bonus_hisob group by foydalanuvchi_id having count(*) > 1) then raise exception 'ACCEPT: sinov bonusi takror'; end if;
end $$;
