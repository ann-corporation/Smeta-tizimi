-- Acceptance: t2_avto_kompaniya_v1 (20270212009900). Faqat migratsiya qo'llangandan keyin, BITTA tranzaksiya, ROLLBACK.
-- Funksiyalar xulqi: supabase/tests/avto-kompaniya-pglite.mjs. Bu yerda sxema, grantlar va ommaviy-maydon chegarasi tekshiriladi.
begin;

do $$
declare t text;
begin
  foreach t in array array['rahbar_lavozimi', 'bosh_hisobchi', 'oked'] loop
    if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 't2_kompaniya' and column_name = t) then
      raise exception 't2_kompaniya.% yo''q', t; end if;
  end loop;
  if to_regclass('public.t2_foydalanuvchi_sozlama') is null then raise exception 't2_foydalanuvchi_sozlama yo''q'; end if;
  if not (select relrowsecurity from pg_class where oid = 'public.t2_foydalanuvchi_sozlama'::regclass) then raise exception 'RLS yoqilmagan'; end if;
  if has_table_privilege('anon', 'public.t2_foydalanuvchi_sozlama', 'select') or has_table_privilege('authenticated', 'public.t2_foydalanuvchi_sozlama', 'select') then
    raise exception 'anon/authenticated sozlamani o''qiy oladi'; end if;

  foreach t in array array[
    'public.t2_kompaniya_yangila_v1(bigint,bigint,integer,text,text,text,text,text,text,text,text,text,uuid,text,text,text)',
    'public.t2_sozlama_ol_v1(bigint)', 'public.t2_sozlama_yoz_v1(bigint,bigint,text,jsonb,uuid)',
    'public.t2_kontragent_stir_taklif_v1(bigint,bigint,text)', 'public.t2_shartnoma_sana_v1(bigint,bigint,date)'] loop
    if to_regprocedure(t) is null then raise exception 'funksiya yo''q: %', t; end if;
    if has_function_privilege('anon', t, 'execute') or has_function_privilege('authenticated', t, 'execute') then
      raise exception 'anon/authenticated chaqira oladi: %', t; end if;
    if not has_function_privilege('service_role', t, 'execute') then raise exception 'service_role chaqira olmaydi: %', t; end if;
  end loop;
  -- Eski 13 parametrli imzo qolmagan (PostgREST ikki variantni ajrata olmaydi).
  if to_regprocedure('public.t2_kompaniya_yangila_v1(bigint,bigint,integer,text,text,text,text,text,text,text,text,text,uuid)') is not null then
    raise exception 'eski t2_kompaniya_yangila_v1 imzosi qolgan'; end if;
  -- STIR taklifi javobi faqat ommaviy maydonlar: funksiya matnida bank/hisob/mfo/manzil/telefon/rahbar yo'q.
  if pg_get_functiondef('public.t2_kontragent_stir_taklif_v1(bigint,bigint,text)'::regprocedure) ~* '(hisob_raqam|mfo|\mbank\M|manzil|telefon|rahbar)' then
    raise exception 'STIR taklifi maxfiy maydonga tegadi'; end if;
end $$;

rollback;
