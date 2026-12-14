-- ACCEPTANCE: T2-IMZO-ZANJIR-V1 (migratsiyadan KEYIN, prod nusxasida yoki rollback tranzaksiyada). Hech narsa saqlanmaydi (rollback).
-- To'liq xatti-harakat isboti: supabase/tests/imzo-zanjir-pglite.mjs.
begin;
do $$
begin
  assert to_regprocedure('public.t2_imzo_hujjat_guard_v1()') is not null, 'guard funksiyasi yo''q';
  assert to_regprocedure('public.t2_shartnoma_imzo_v1(bigint,bigint,bigint,text,uuid)') is not null, 't2_shartnoma_imzo_v1 yo''q';
  assert to_regprocedure('public.t2_bitim_imzo_v1(bigint,bigint,text,text,uuid)') is not null, 't2_bitim_imzo_v1 yo''q';
  assert to_regprocedure('public.t2_akt_tasdiqlash_v1(bigint,bigint,integer,uuid)') is not null, 't2_akt_tasdiqlash_v1 yo''q';
  assert to_regprocedure('public.t2_akt_bekor_v1(bigint,bigint,text,integer,uuid)') is not null, 't2_akt_bekor_v1 yo''q';
  assert to_regprocedure('public.t2_akt_tasdiqlash(bigint,integer,text,uuid)') is not null, 'eski t2_akt_tasdiqlash o''ram sifatida qolishi kerak';
  assert exists (select 1 from pg_trigger where tgname = 't2_shartnoma_imzo_guard_trg' and tgrelid = 'public.t2_shartnoma'::regclass), 'shartnoma guard trigger yo''q';
  assert exists (select 1 from pg_trigger where tgname = 't2_bitim_imzo_guard_trg' and tgrelid = 'public.t2_bitim'::regclass), 'bitim guard trigger yo''q';
  assert exists (select 1 from pg_trigger where tgname = 't2_akt_bildirish_trg' and tgrelid = 'public.t2_akt'::regclass), 'akt bildirish trigger yo''q';
  -- Backfill: faol/yopilgan qatorlar (kompaniya 17 dan tashqari) imzolangan deb belgilangan.
  assert not exists (select 1 from public.t2_shartnoma where holat in ('faol','yopilgan') and imzo_vaqti is null and kompaniya_id is distinct from 17), 'shartnoma backfill to''liq emas';
  assert not exists (select 1 from public.t2_bitim where holat in ('faol','yopilgan') and imzo_vaqti is null and egasi_kompaniya_id is distinct from 17), 'bitim backfill to''liq emas';
  -- Anon/authenticated imzo RPC larini chaqira olmaydi.
  assert not has_function_privilege('anon', 'public.t2_shartnoma_imzo_v1(bigint,bigint,bigint,text,uuid)', 'execute'), 'anon imzo RPC ga ega';
  assert not has_function_privilege('authenticated', 'public.t2_akt_tasdiqlash_v1(bigint,bigint,integer,uuid)', 'execute'), 'authenticated tasdiqlash_v1 ga ega';
  raise notice 'imzo-zanjir acceptance OK';
end $$;
rollback;
