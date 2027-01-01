-- Qabul 20270304150000 (taklifni oldindan ko'rish). Migratsiya qo'llangandan KEYIN. Oddiy SQL: hammasi BEGIN..ROLLBACK ichida, hech narsa saqlanmaydi.
-- Test kompaniya bazadan o'zi tanlanadi: kompaniya 17 EMAS, faol, faol boss a'zosi bor birinchi kompaniya (topilmasa - 2-3 bo'limlar o'tkazib yuboriladi, NOTICE).
begin;
-- 1. Imzo xossalari va yaroqsiz kirish.
do $$ declare f constant text := 'public.t2_kirish_taklif_korish_v1(text,text,text)'; begin
  if not (select p.prosecdef and p.proconfig::text like '%search_path=public, pg_temp%' from pg_proc p where p.oid = to_regprocedure(f)) then raise exception 'IMZO XOSSALARI'; end if;
  if has_function_privilege('anon', f, 'execute') or has_function_privilege('authenticated', f, 'execute') or not has_function_privilege('service_role', f, 'execute') then raise exception 'GRANT NOTOGRI'; end if;
  if (public.t2_kirish_taklif_korish_v1('havola', 'x', 'qabul') ->> 'code') is distinct from 'TAKLIF_YAROQSIZ' then raise exception 'NOTOGRI XESH'; end if;
  if (public.t2_kirish_taklif_korish_v1('boshqa', repeat('a', 64), 'qabul') ->> 'code') is distinct from 'TAKLIF_YAROQSIZ' then raise exception 'NOTOGRI TUR'; end if;
  if (public.t2_kirish_taklif_korish_v1('telefon', repeat('a', 64), 'qabul') ->> 'code') is distinct from 'TAKLIF_YAROQSIZ' then raise exception 'YOQ TAKLIF'; end if;
end $$;
do $$ declare kid bigint; aid bigint; v_nom text; r jsonb; h constant text := repeat('ab', 32); v_id bigint; begin
  select z.kompaniya_id, z.foydalanuvchi_id, k.nom into kid, aid, v_nom from public.t2_azolik z
    join public.t2_kompaniya k on k.id = z.kompaniya_id and k.faol join public.t2_foydalanuvchi u on u.id = z.foydalanuvchi_id and u.holat = 'faol'
   where z.rol = 'boss' and z.holat = 'faol' and z.kompaniya_id <> 17 order by z.id limit 1;
  if kid is null then raise notice 'test kompaniya topilmadi - 2-3 bo''limlar o''tkazib yuborildi'; return; end if;
  -- 2. Haqiqiy havola: kompaniya nomi va lavozim, boshqa hech narsa.
  r := public.t2_ish_joyi_taklif_yarat_v1(aid, kid, h, 'prorab', 24, 1, null, gen_random_uuid());
  if (r ->> 'ok')::boolean is not true then raise exception 'TAKLIF YARATILMADI: %', r; end if;
  r := public.t2_kirish_taklif_korish_v1('havola', h, 'qabul');
  if r is distinct from jsonb_build_object('ok', true, 'kompaniya', v_nom, 'rol', 'prorab') then raise exception 'KORISH: %', r; end if;
  -- 3. Bekor qilingan havola ko'rinmaydi.
  update public.t2_ish_joyi_taklif set holat = 'bekor' where kod_xesh = h returning id into v_id;
  if (public.t2_kirish_taklif_korish_v1('havola', h, 'qabul') ->> 'code') is distinct from 'TAKLIF_YAROQSIZ' then raise exception 'BEKOR HAVOLA KORINDI'; end if;
  raise notice 'taklifni oldindan ko''rish qabuli: hammasi joyida (kompaniya %)', kid;
end $$;
rollback;
