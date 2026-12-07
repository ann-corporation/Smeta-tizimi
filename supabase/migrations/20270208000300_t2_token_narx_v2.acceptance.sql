begin;
do $$ begin
  if (select count(*) from public.t2_token_narx_tolovchi where toifa = 'bepul') < 40 then raise exception 'ACCEPT: bepul seed yetarli emas'; end if;
  if (select count(*) from public.t2_token_narx_tolovchi where toifa = 'pullik') < 19 then raise exception 'ACCEPT: pullik seed yetarli emas'; end if;
  if exists (select 1 from public.t2_token_narx_tolovchi where amal_kodi <> 'disk_ortiqcha' and (token <> 0 or holat <> 'tasdiqlanmagan')) then raise exception 'ACCEPT: sukut 0/tasdiqlanmagan buzilgan'; end if;
  if exists (select 1 from public.t2_token_narx_tolovchi where yechish_nuqtasi and amal_kodi <> 'tolov_yoz') then raise exception 'ACCEPT: yechish nuqtasi faqat tolov_yoz'; end if;
  if not exists (select 1 from public.t2_token_narx_tolovchi where amal_kodi in ('hujjat_imzo','imzo_tizim','imzo_eri') and toifa = 'bepul') then raise exception 'ACCEPT: imzo bepul emas'; end if;
  if has_table_privilege('authenticated', 'public.t2_token_narx_tolovchi', 'select') then raise exception 'ACCEPT: jadval yopiq bo''lishi kerak'; end if;
  if (select count(*) from public.t2_token_narx_tolovchi where amal_kodi = 'tolov_yoz') <> 2 then raise exception 'ACCEPT: ko''p to''lovchi'; end if;
  if not exists (select 1 from public.t2_token_narx_tolovchi where amal_kodi = 'disk_ortiqcha' and komissiya_turi = 'koeff' and token = 2
     and (parametr->>'bepul_mb_foydalanuvchi')::int = 100 and (parametr->>'bepul_mb_kompaniya')::int = 300) then raise exception 'ACCEPT: disk narxi (egasi 05.12)'; end if;
end $$;
rollback;
