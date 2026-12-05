-- Q3-AI-NAZORAT-QABUL-SAHIFA-20261205 acceptance (o'zgarish qoldirmaydi).
begin;
do $$ begin
  if not exists (select 1 from public.t2_token_narx_tolovchi where amal_kodi = 'ai_tahlil_nazorat' and tolovchi = 'qiymat_oluvchi'
     and toifa = 'pullik' and token = 0 and holat = 'tasdiqlanmagan' and not yechish_nuqtasi
     and parametr->>'narx_kodi' = 'AI_TAHLIL_NAZORAT' and parametr->'ai_amal_kodlari' ? 'nazorat_yordam' and parametr->'ai_amal_kodlari' ? 'qabul_yordam')
  then raise exception 'ACCEPT: AI_TAHLIL_NAZORAT qatori (pullik, 0, tasdiqlanmagan) yo''q'; end if;
  if exists (select 1 from public.t2_token_narx where amal in ('ai_tahlil_nazorat', 'nazorat_yordam', 'qabul_yordam')) then
    raise exception 'ACCEPT: eski t2_token_narx ga jonli qator qo''shilmasligi kerak'; end if;
end $$;
rollback;
