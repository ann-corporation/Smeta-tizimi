-- Qabul (faqat o'qish): SHARTNOMA-OSHISH-SKLAD-20261208.
do $$
declare v jsonb;
begin
  if to_regprocedure('public._t2_f2_shartnoma_limit_v1(bigint,bigint,jsonb)') is null then raise exception 'SHARTNOMA_LIMIT: limit funksiyasi yo''q'; end if;
  if to_regprocedure('public.t2_f2_shartnoma_limit_ruxsat_v1(bigint,bigint,bigint,text,uuid)') is null then raise exception 'SHARTNOMA_LIMIT: ruxsat funksiyasi yo''q'; end if;
  if has_function_privilege('authenticated', 'public.t2_f2_shartnoma_limit_ruxsat_v1(bigint,bigint,bigint,text,uuid)', 'execute')
     or has_function_privilege('anon', 'public._t2_f2_shartnoma_limit_v1(bigint,bigint,jsonb)', 'execute') then
    raise exception 'SHARTNOMA_LIMIT: funksiya anon/authenticated ga ochiq'; end if;
  if not exists (select 1 from pg_trigger where tgname = 't2_akt_zz_shartnoma_limit_trg' and tgrelid = 'public.t2_akt'::regclass) then
    raise exception 'SHARTNOMA_LIMIT: trigger yo''q'; end if;
  if not exists (select 1 from pg_proc p where p.proname = 't2_f2_qoralama_preview_v1' and p.prosrc like '%shartnoma_limit%') then
    raise exception 'SHARTNOMA_LIMIT: preview limitni qaytarmaydi'; end if;
  if not exists (select 1 from pg_proc p where p.proname = '_t2_qator_transport_xato_v1' and p.prosrc like '%SKLAD_PODVAL_TAKROR%' and p.prosrc like '%SKLAD_USKUNA_MATERIAL_KAT%') then
    raise exception 'SKLAD: transport auditi sklad tekshiruvini o''z ichiga olmaydi'; end if;
  -- mavjud bo'lmagan obyekt - tekshirilmaydi (xato emas)
  v := public._t2_f2_shartnoma_limit_v1(-1, null);
  if (v->>'tekshirildi')::boolean is not false then raise exception 'SHARTNOMA_LIMIT: yo''q obyekt tekshirilmasligi kerak'; end if;
end $$;
