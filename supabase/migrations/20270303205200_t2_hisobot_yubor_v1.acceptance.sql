-- 20270303205200 qabul tekshiruvi: FAQAT O'QISH.
do $$ declare f text; begin
  foreach f in array array['_t2_maydon_hisobot_oluvchilar_v1(bigint,bigint)', '_t2_maydon_hisobot_tashqi_v1(bigint)', '_t2_maydon_tashqi_odam_v1(bigint,bigint)', 't2_maydon_hisobot_yubor_v1(bigint,bigint,uuid,bigint)', 't2_tomon_kunlik_hisobot_v1(bigint,bigint,text)', 't2_maydon_ol_v1(bigint,bigint,text,jsonb)'] loop
    if to_regprocedure('public.' || f) is null then raise exception 'funksiya yo''q: %', f; end if;
    if has_function_privilege('anon', 'public.' || f, 'execute') or has_function_privilege('authenticated', 'public.' || f, 'execute') then raise exception 'brauzerga ochiq: %', f; end if;
  end loop;
  if position('/*KHY*/' in pg_get_functiondef('public.t2_maydon_ol_v1(bigint,bigint,text,jsonb)'::regprocedure)) = 0 then raise exception 'KHY yamog''i yo''q'; end if;
  if not exists (select 1 from public.t2_tomon_resurs where kalit = 'kunlik_hisobot' and faol) then raise exception 'katalogda kunlik_hisobot yo''q'; end if;
  if exists (select 1 from public.t2_tomon_grant_shablon where resurs = 'kunlik_hisobot' and faol) then raise exception 'kunlik_hisobot o''zidan o''zi ochiladi'; end if;
end $$;
select 'hisobot_yubor_v1 OK' as holat;
